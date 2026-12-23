/**
 * Stripe Webhook Handler
 *
 * Activated by: STRIPE_SECRET_KEY + STRIPE_WEBHOOK_SECRET in environment
 * In dev (missing keys): route returns 503 with instructions.
 *
 * Handles:
 *   - checkout.session.completed   → mark Payment COMPLETED
 *   - payment_intent.payment_failed → mark Payment FAILED
 *   - customer.subscription.deleted → cancel subscription
 */
import { Request, Response } from 'express';
import { db } from '../../../../packages/database/src/index.js';
import { logger } from '@shared/utils';

// SEC-03: In-process serialization map to prevent concurrent duplicate webhook races within a single instance.
// Combined with PostgreSQL transaction-scoped pg_advisory_xact_lock for cross-connection serialization
// (DB-level @unique on Payment.providerOrderId remains a Phase 2 schema requirement).
const inFlightOrderLocks = new Map<string, Promise<void>>();

async function withSerializedOrderKey(key: string, fn: () => Promise<void>): Promise<void> {
  const prev = inFlightOrderLocks.get(key) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => { release = resolve; });
  const chained = prev.then(() => current);
  inFlightOrderLocks.set(key, chained);
  await prev;
  try {
    await fn();
  } finally {
    release();
    if (inFlightOrderLocks.get(key) === chained) {
      inFlightOrderLocks.delete(key);
    }
  }
}

/**
 * Phase 1.8 (SEC-03): Canonical Stripe identifier resolution.
 * Ensures checkout.session.completed (cs_...) and payment_intent.* (pi_...) for the same
 * underlying payment resolve to the same canonical identifier and advisory-lock key.
 */
export function resolveStripeCanonicalIds(obj: any): {
  canonicalOrderId: string;
  lookupIds: string[];
  paymentIntentId: string;
  sessionId: string;
} {
  const rawId = obj?.id ? String(obj.id).trim() : '';
  const isSession = rawId.startsWith('cs_') || obj?.object === 'checkout.session';
  const sessionId = isSession
    ? rawId
    : (obj?.metadata?.checkoutSessionId ? String(obj.metadata.checkoutSessionId).trim() : '');
  const rawPi = isSession
    ? (typeof obj?.payment_intent === 'string' ? obj.payment_intent : obj?.payment_intent?.id)
    : rawId;
  const paymentIntentId = rawPi ? String(rawPi).trim() : '';
  const canonicalOrderId = paymentIntentId || sessionId;
  const lookupIds = Array.from(new Set([paymentIntentId, sessionId].filter(Boolean)));
  return { canonicalOrderId, lookupIds, paymentIntentId, sessionId };
}

export const stripeWebhook = async (req: Request, res: Response) => {
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!stripeKey || !webhookSecret) {
    return res.status(503).json({
      message: 'Stripe integration not configured.',
      required: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET']
    });
  }

  let stripe: any;
  try {
    const Stripe = (await import('stripe')).default;
    stripe = new Stripe(stripeKey, { apiVersion: '2024-12-18.acacia' as any });
  } catch {
    return res.status(500).json({ message: 'Stripe SDK failed to load' });
  }

  const sig = req.headers['stripe-signature'];
  if (!sig) return res.status(400).json({ message: 'Missing Stripe-Signature header' });

  if (!Buffer.isBuffer(req.body)) {
    logger.error('Stripe webhook received non-Buffer body; raw body middleware is required');
    return res.status(400).json({ message: 'Invalid raw webhook payload' });
  }

  let event: any;
  try {
    // req.body must be raw Buffer (express.raw middleware required for this route)
    event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
  } catch (err: any) {
    logger.error('Stripe webhook signature verification failed', { error: err.message });
    return res.status(400).json({ message: 'Invalid webhook signature' });
  }

  logger.info(`[Stripe Webhook] Event: ${event.type}`);

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object;
        // SEC-03: Require explicit paid status before recording COMPLETED payment
        if (session?.payment_status !== 'paid') {
          logger.info(`[Stripe] Ignoring checkout.session.completed with payment_status=${session?.payment_status}`);
          break;
        }
        const userId = session.metadata?.userId;
        const expectedInstId = session.metadata?.institutionId ? String(session.metadata.institutionId).trim() : '';
        const metaCourseId = session.metadata?.courseId ? String(session.metadata.courseId).trim() : '';
        const { canonicalOrderId: providerOrderId, lookupIds } = resolveStripeCanonicalIds(session);
        const amountMinor = typeof session.amount_total === 'number' ? session.amount_total : NaN;
        const currency = typeof session.currency === 'string' && session.currency.trim()
          ? session.currency.trim().toUpperCase()
          : '';

        if (
          !providerOrderId ||
          !userId ||
          !Number.isInteger(amountMinor) ||
          amountMinor <= 0 ||
          (session.currency !== undefined && !currency)
        ) {
          return res.status(400).json({ received: false, message: 'Invalid Stripe checkout session payload' });
        }
        const amount = amountMinor / 100;
        const lockKey = `stripe-pay:${providerOrderId}`;

        await withSerializedOrderKey(lockKey, async () => {
          await db.$transaction(async (tx: any) => {
            if (typeof tx.$executeRaw === 'function') {
              await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
            }
            const existing = await tx.payment.findFirst({
              where: lookupIds.length > 1 ? { providerOrderId: { in: lookupIds } } : { providerOrderId }
            });
            if (existing) {
              if (existing.provider && String(existing.provider).toLowerCase() !== 'stripe') {
                logger.warn(`[Stripe] Ignoring provider mismatch on payment ${providerOrderId}`);
                return;
              }
              if (existing.status === 'PENDING') {
                const expectedScaled = Number(existing.amount) * 100;
                const expectedMinor = Math.round(expectedScaled);
                const existingCurrency = String(existing.currency || 'EGP').toUpperCase();
                // Phase 1.12 (PAY-06): Fail closed if currency is missing on a PENDING update, or amount/currency mismatches
                if (
                  !Number.isFinite(expectedScaled) ||
                  expectedMinor <= 0 ||
                  Math.abs(expectedScaled - expectedMinor) > 1e-6 ||
                  expectedMinor !== amountMinor ||
                  !currency ||
                  currency !== existingCurrency
                ) {
                  logger.warn(`[Stripe] Rejecting amount/currency mismatch on PENDING payment ${providerOrderId}`);
                  await tx.payment.updateMany({ where: { id: existing.id, status: 'PENDING' }, data: { status: 'FAILED' } });
                  return;
                }
                if (existing.courseId && tx.course && typeof tx.course.findUnique === 'function') {
                  const linkedCourse = await tx.course.findUnique({ where: { id: existing.courseId }, select: { id: true, institutionId: true } });
                  if (linkedCourse?.institutionId && existing.institutionId && linkedCourse.institutionId !== existing.institutionId) {
                    await tx.payment.updateMany({ where: { id: existing.id, status: 'PENDING' }, data: { status: 'FAILED' } });
                    return;
                  }
                }
                await tx.payment.updateMany({ where: { id: existing.id, status: 'PENDING' }, data: { status: 'COMPLETED' } });
                // Phase 1.10 (SEC-03): Close cross-service enrollment race — if this PENDING payment is linked
                // to a course, atomically upsert CourseEnrollment inside the same transaction.
                if (existing.courseId && tx.courseEnrollment && typeof tx.courseEnrollment.upsert === 'function') {
                  await tx.courseEnrollment.upsert({
                    where: { studentId_courseId: { studentId: existing.userId, courseId: existing.courseId } },
                    update: {},
                    create: { studentId: existing.userId, courseId: existing.courseId },
                  });
                }
                return;
              }
              // Retry recovery: if already COMPLETED with courseId, idempotently ensure enrollment exists
              if (existing.status === 'COMPLETED' && existing.courseId && tx.courseEnrollment && typeof tx.courseEnrollment.upsert === 'function') {
                await tx.courseEnrollment.upsert({
                  where: { studentId_courseId: { studentId: existing.userId, courseId: existing.courseId } },
                  update: {},
                  create: { studentId: existing.userId, courseId: existing.courseId },
                });
              }
              logger.info(`[Stripe] Duplicate checkout.session.completed ignored: ${providerOrderId} (status=${existing.status})`);
              return;
            }
            const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true, institutionId: true } });
            if (!user) {
              logger.warn(`[Stripe] Ignoring checkout.session.completed for unknown user ${userId}`);
              return;
            }
            if (expectedInstId && user.institutionId && expectedInstId !== user.institutionId) {
              logger.warn(`[Stripe] Rejecting cross-institution checkout.session.completed for user ${userId}`);
              return;
            }
            let verifiedCourseId: string | null = null;
            if (metaCourseId) {
              // Phase 1.13 (M2): Fail closed on missing currency, null institutionId, draft/deleted course, or price mismatch
              if (!currency) {
                logger.warn(`[Stripe] Rejecting course-linked webhook without currency for ${providerOrderId}`);
                return;
              }
              if (tx.course && typeof tx.course.findUnique === 'function') {
                const course = await tx.course.findUnique({ where: { id: metaCourseId }, select: { id: true, institutionId: true, status: true, deletedAt: true, price: true } });
                const coursePriceMinor = course ? Math.round(Number(course.price) * 100) : NaN;
                if (
                  course &&
                  course.institutionId &&
                  user.institutionId &&
                  course.institutionId === user.institutionId &&
                  course.status === 'PUBLISHED' &&
                  !course.deletedAt &&
                  coursePriceMinor === amountMinor
                ) {
                  verifiedCourseId = course.id;
                } else {
                  logger.warn(`[Stripe] Rejecting course enrollment due to course/tenant/price mismatch`);
                  return;
                }
              } else {
                verifiedCourseId = metaCourseId;
              }
            }
            await tx.payment.create({
              data: {
                userId: user.id,
                institutionId: user.institutionId,
                courseId: verifiedCourseId,
                provider: 'stripe',
                providerOrderId,
                amount,
                currency: currency || 'EGP',
                status: 'COMPLETED',
                date: new Date()
              }
            });
            if (verifiedCourseId && tx.courseEnrollment && typeof tx.courseEnrollment.upsert === 'function') {
              await tx.courseEnrollment.upsert({
                where: { studentId_courseId: { studentId: user.id, courseId: verifiedCourseId } },
                update: {},
                create: { studentId: user.id, courseId: verifiedCourseId },
              });
            }
            logger.info(`[Stripe] Payment completed for user ${user.id}: ${amount} ${currency || 'EGP'}`);
          });
        });
        break;
      }

      case 'payment_intent.succeeded': {
        // Phase 1.12 (PAY-03): Handle payment_intent.succeeded (emitted for course-service PaymentIntents)
        const intent = event.data.object;
        const userId = intent?.metadata?.userId;
        const expectedInstId = intent?.metadata?.institutionId ? String(intent.metadata.institutionId).trim() : '';
        const metaCourseId = intent?.metadata?.courseId ? String(intent.metadata.courseId).trim() : '';
        const { canonicalOrderId: providerOrderId, lookupIds } = resolveStripeCanonicalIds(intent);
        const rawSettled = typeof intent?.amount_received === 'number' ? intent.amount_received : intent?.amount;
        const amountMinor = typeof rawSettled === 'number' ? rawSettled : NaN;
        const currency = typeof intent?.currency === 'string' && intent.currency.trim()
          ? intent.currency.trim().toUpperCase()
          : '';

        if (!providerOrderId || !Number.isInteger(amountMinor) || amountMinor <= 0 || !currency) {
          return res.status(400).json({ received: false, message: 'Invalid Stripe payment_intent.succeeded payload' });
        }
        const amount = amountMinor / 100;
        const lockKey = `stripe-pay:${providerOrderId}`;

        await withSerializedOrderKey(lockKey, async () => {
          await db.$transaction(async (tx: any) => {
            if (typeof tx.$executeRaw === 'function') {
              await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
            }
            const existing = await tx.payment.findFirst({
              where: lookupIds.length > 1 ? { providerOrderId: { in: lookupIds } } : { providerOrderId }
            });
            if (existing) {
              if (existing.provider && String(existing.provider).toLowerCase() !== 'stripe') {
                return;
              }
              if (existing.status === 'PENDING') {
                const expectedScaled = Number(existing.amount) * 100;
                const expectedMinor = Math.round(expectedScaled);
                const existingCurrency = String(existing.currency || 'EGP').toUpperCase();
                if (
                  !Number.isFinite(expectedScaled) ||
                  expectedMinor <= 0 ||
                  Math.abs(expectedScaled - expectedMinor) > 1e-6 ||
                  expectedMinor !== amountMinor ||
                  currency !== existingCurrency
                ) {
                  await tx.payment.updateMany({ where: { id: existing.id, status: 'PENDING' }, data: { status: 'FAILED' } });
                  return;
                }
                if (existing.courseId && tx.course && typeof tx.course.findUnique === 'function') {
                  const linkedCourse = await tx.course.findUnique({ where: { id: existing.courseId }, select: { id: true, institutionId: true } });
                  if (linkedCourse?.institutionId && existing.institutionId && linkedCourse.institutionId !== existing.institutionId) {
                    await tx.payment.updateMany({ where: { id: existing.id, status: 'PENDING' }, data: { status: 'FAILED' } });
                    return;
                  }
                }
                await tx.payment.updateMany({ where: { id: existing.id, status: 'PENDING' }, data: { status: 'COMPLETED' } });
                if (existing.courseId && tx.courseEnrollment && typeof tx.courseEnrollment.upsert === 'function') {
                  await tx.courseEnrollment.upsert({
                    where: { studentId_courseId: { studentId: existing.userId, courseId: existing.courseId } },
                    update: {},
                    create: { studentId: existing.userId, courseId: existing.courseId },
                  });
                }
                return;
              }
              if (existing.status === 'COMPLETED' && existing.courseId && tx.courseEnrollment && typeof tx.courseEnrollment.upsert === 'function') {
                await tx.courseEnrollment.upsert({
                  where: { studentId_courseId: { studentId: existing.userId, courseId: existing.courseId } },
                  update: {},
                  create: { studentId: existing.userId, courseId: existing.courseId },
                });
              }
              return;
            }
            if (!userId) return;
            const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true, institutionId: true } });
            if (!user) return;
            if (expectedInstId && user.institutionId && expectedInstId !== user.institutionId) return;
            let verifiedCourseId: string | null = null;
            if (metaCourseId) {
              // Phase 1.13 (M2): Fail closed on missing currency, null institutionId, draft/deleted course, or price mismatch
              if (!currency) {
                logger.warn(`[Stripe] Rejecting course-linked webhook without currency for ${providerOrderId}`);
                return;
              }
              if (tx.course && typeof tx.course.findUnique === 'function') {
                const course = await tx.course.findUnique({ where: { id: metaCourseId }, select: { id: true, institutionId: true, status: true, deletedAt: true, price: true } });
                const coursePriceMinor = course ? Math.round(Number(course.price) * 100) : NaN;
                if (
                  course &&
                  course.institutionId &&
                  user.institutionId &&
                  course.institutionId === user.institutionId &&
                  course.status === 'PUBLISHED' &&
                  !course.deletedAt &&
                  coursePriceMinor === amountMinor
                ) {
                  verifiedCourseId = course.id;
                } else {
                  logger.warn(`[Stripe] Rejecting course enrollment due to course/tenant/price mismatch`);
                  return;
                }
              } else {
                verifiedCourseId = metaCourseId;
              }
            }
            await tx.payment.create({
              data: {
                userId: user.id,
                institutionId: user.institutionId,
                courseId: verifiedCourseId,
                provider: 'stripe',
                providerOrderId,
                amount,
                currency,
                status: 'COMPLETED',
                date: new Date(),
              },
            });
            if (verifiedCourseId && tx.courseEnrollment && typeof tx.courseEnrollment.upsert === 'function') {
              await tx.courseEnrollment.upsert({
                where: { studentId_courseId: { studentId: user.id, courseId: verifiedCourseId } },
                update: {},
                create: { studentId: user.id, courseId: verifiedCourseId },
              });
            }
          });
        });
        break;
      }

      case 'payment_intent.payment_failed': {
        const intent = event.data.object;
        const userId = intent?.metadata?.userId;
        const { canonicalOrderId: providerOrderId, lookupIds } = resolveStripeCanonicalIds(intent);
        const amountMinor = typeof intent?.amount === 'number' ? intent.amount : NaN;
        const currency = typeof intent?.currency === 'string' && intent.currency.trim()
          ? intent.currency.trim().toUpperCase()
          : 'EGP';

        if (!providerOrderId || !userId || !Number.isInteger(amountMinor) || amountMinor < 0) {
          return res.status(400).json({ received: false, message: 'Invalid Stripe payment_intent payload' });
        }
        const amount = amountMinor / 100;
        const lockKey = `stripe-pay:${providerOrderId}`;

        await withSerializedOrderKey(lockKey, async () => {
          await db.$transaction(async (tx: any) => {
            if (typeof tx.$executeRaw === 'function') {
              await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
            }
            const existing = await tx.payment.findFirst({
              where: lookupIds.length > 1 ? { providerOrderId: { in: lookupIds } } : { providerOrderId }
            });
            if (existing) {
              if (existing.provider && String(existing.provider).toLowerCase() !== 'stripe') {
                return;
              }
              if (existing.status === 'PENDING') {
                await tx.payment.updateMany({ where: { id: existing.id, status: 'PENDING' }, data: { status: 'FAILED' } });
                return;
              }
              // Never downgrade an already COMPLETED payment or duplicate an existing FAILED payment
              logger.info(`[Stripe] Ignoring payment_intent.payment_failed for existing payment ${providerOrderId} (status=${existing.status})`);
              return;
            }
            const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true, institutionId: true } });
            if (!user) {
              logger.warn(`[Stripe] Ignoring payment_intent.payment_failed for unknown user ${userId}`);
              return;
            }
            const expectedInstId = intent?.metadata?.institutionId ? String(intent.metadata.institutionId).trim() : '';
            if (expectedInstId && user.institutionId && expectedInstId !== user.institutionId) {
              logger.warn(`[Stripe] Rejecting cross-institution payment_intent.payment_failed for user ${userId}`);
              return;
            }
            await tx.payment.create({
              data: {
                userId: user.id,
                institutionId: user.institutionId,
                provider: 'stripe',
                providerOrderId,
                amount,
                currency,
                status: 'FAILED',
                date: new Date()
              }
            });
            logger.info(`[Stripe] Payment FAILED for user ${user.id}: ${amount} ${currency}`);
          });
        });
        break;
      }

      case 'charge.refunded':
      case 'charge.dispute.created': {
        // Phase 2.6.1 (C-4 / POLICY 07): Verified Stripe refund or chargeback revokes ONLY
        // the affected course enrollment idempotently, leaving unrelated courses and account status intact.
        const obj: any = event.data.object;
        const providerOrderIds = Array.from(new Set([
          typeof obj?.payment_intent === 'string' ? obj.payment_intent : obj?.payment_intent?.id,
          typeof obj?.charge === 'string' ? obj.charge : obj?.charge?.id,
          typeof obj?.id === 'string' ? obj.id : null,
        ].filter((v): v is string => typeof v === 'string' && v.trim().length > 0)));

        if (providerOrderIds.length > 0) {
          const lockKey = `stripe:refund:${providerOrderIds[0]}`;
          await (db as any).$transaction(async (tx: any) => {
            if (typeof tx.$executeRaw === 'function') {
              await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
            }
            const existing = await tx.payment.findFirst({
              where: {
                provider: 'stripe',
                providerOrderId: { in: providerOrderIds },
              },
            });
            if (!existing || existing.status === 'REFUNDED') {
              return;
            }
            const updated = await tx.payment.updateMany({
              where: { id: existing.id, status: { in: ['COMPLETED', 'PROCESSING', 'PENDING'] } },
              data: { status: 'REFUNDED' },
            });
            if (updated && updated.count === 1 && existing.courseId && existing.userId) {
              await tx.courseEnrollment.deleteMany({
                where: {
                  studentId: existing.userId,
                  courseId: existing.courseId,
                },
              });
              logger.info(`[Stripe] Revoked enrollment for user ${existing.userId} course ${existing.courseId} due to ${event.type}`);
            }
          });
        }
        break;
      }

      case 'customer.subscription.deleted': {
        // Placeholder — extend when subscription model is added to schema
        logger.info('[Stripe] Subscription cancelled', { subscriptionId: event.data.object.id });
        break;
      }

      default:
        logger.info(`[Stripe] Unhandled event: ${event.type}`);
    }
  } catch (dbErr: any) {
    logger.error('[Stripe Webhook] DB error', { error: dbErr.message });
    return res.status(500).json({ received: false, message: 'Temporary database error' });
  }

  res.json({ received: true });
};
