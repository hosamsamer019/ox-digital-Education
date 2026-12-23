import { Request, Response } from 'express';
import { getPaymentProvider, listAvailableProviders } from '../services/payment/index.js';
import { db } from '../../../../packages/database/src/index.js';
import { AuthRequest } from '../middlewares/auth.middleware.js';

/**
 * Phase 1.8 (SEC-03): Convert a monetary major-unit number to exact integer minor units (piasters/cents).
 * Returns null for non-finite, zero, negative, or invalid sub-cent fractional precision (>2 decimal places).
 */
export function parseExactMinorUnits(amount: unknown): number | null {
  const num = typeof amount === 'number' ? amount : Number(amount);
  if (!Number.isFinite(num) || num <= 0) return null;
  const scaled = num * 100;
  const rounded = Math.round(scaled);
  // Reject sub-cent fractional precision (e.g., 10.999 -> scaled 1099.9, diff 0.1 > 1e-6)
  if (Math.abs(scaled - rounded) > 1e-6) return null;
  return rounded;
}

/**
 * POST /api/payments/create
 * Body: { provider, courseId, amount }
 */
export const createPayment = async (req: AuthRequest, res: Response) => {
  try {
    const { provider: providerName, courseId, amount: clientAmount } = req.body;
    const userId = req.user?.userId;
    const userEmail = req.user?.email || '';
    const userName = (req.user as any)?.name || 'Student';

    if (!userId) return res.status(401).json({ message: 'Unauthorized' });
    // Phase 1.13 (M3): Fail closed on empty or non-student role
    const callerRole = String(req.user?.role || '').toUpperCase();
    if (!['ONLINE_STUDENT', 'CENTER_STUDENT', 'STUDENT'].includes(callerRole)) {
      return res.status(403).json({ message: 'Forbidden: Only student accounts can initiate course payments' });
    }
    if (!providerName || !courseId) {
      return res.status(400).json({ message: 'Missing required fields: provider, courseId' });
    }

    // Authoritative course lookup from database + SEC-03 fail-closed tenant isolation check
    const callerInstitutionId = (req as any).tenantContext?.institutionId || req.user?.institutionId;
    if (!callerInstitutionId) {
      return res.status(403).json({ message: 'Forbidden: Missing authoritative institution context' });
    }

    const course = await (db as any).course.findUnique({ where: { id: courseId } });
    if (!course) {
      return res.status(404).json({ message: 'Course not found' });
    }
    // Phase 1.8 (SEC-03): Fail closed when course lacks institutionId or belongs to another institution
    if (!course.institutionId || course.institutionId !== callerInstitutionId) {
      return res.status(403).json({ message: 'Forbidden: Cross-institution course payment is prohibited' });
    }
    // Phase 1.12 (PAY-08) & Phase 1.13 (M3): Block payment for draft/archived courses, academic-level mismatch, and duplicate enrollment
    if ((course.status && course.status !== 'PUBLISHED') || course.deletedAt) {
      return res.status(403).json({ message: 'Forbidden: Course is not published or has been archived' });
    }
    if ((db as any).user && typeof (db as any).user.findUnique === 'function') {
      const student = await (db as any).user.findUnique({ where: { id: userId } });
      if (student) {
        if (student.country && student.educationLevel && student.gradeLevel && course.country && course.educationLevel && course.gradeLevel) {
          if (student.country !== course.country || student.educationLevel !== course.educationLevel || student.gradeLevel !== course.gradeLevel) {
            return res.status(403).json({ message: 'Academic level mismatch. You cannot purchase this course.' });
          }
        } else if (student.academicLevel && course.academicLevel && student.academicLevel !== course.academicLevel) {
          return res.status(403).json({ message: 'Academic level mismatch. You cannot purchase this course.' });
        }
      }
    }
    if ((db as any).courseEnrollment && typeof (db as any).courseEnrollment.findFirst === 'function') {
      const alreadyEnrolled = await (db as any).courseEnrollment.findFirst({
        where: { studentId: userId, courseId },
      });
      if (alreadyEnrolled) {
        return res.status(409).json({ message: 'Already enrolled in this course' });
      }
    }

    const authoritativeAmount = Number(course.price) || 0;
    const expectedMinor = parseExactMinorUnits(authoritativeAmount);
    if (expectedMinor === null) {
      return res.status(400).json({ message: 'Invalid course price configuration' });
    }

    // Reject client-side price tampering if client attempted to send custom amount
    if (clientAmount !== undefined) {
      const clientMinor = parseExactMinorUnits(clientAmount);
      if (clientMinor === null || clientMinor !== expectedMinor) {
        return res.status(400).json({ message: 'Invalid payment amount. Course price mismatch.' });
      }
    }

    const normalizedProvider = String(providerName).trim().toLowerCase();
    let provider: any;
    try {
      provider = getPaymentProvider(normalizedProvider);
    } catch {
      return res.status(400).json({ message: 'Unknown payment provider' });
    }

    // Create payment intent on the external provider with authoritative DB price
    const intent = await provider.createPaymentIntent({
      amount: authoritativeAmount,
      currency: 'EGP',
      userId,
      courseId,
      institutionId: callerInstitutionId,
      customerEmail: userEmail,
      customerName: userName,
    });

    // Phase 2.6.3A (H-2.6): Normalize empty/whitespace providerOrderId to null to prevent empty-string collisions
    const normalizedProviderOrderId =
      typeof intent.providerOrderId === 'string' && intent.providerOrderId.trim().length > 0
        ? intent.providerOrderId.trim()
        : null;

    // Record in database with authoritative institutionId & branchId
    const payment = await (db as any).payment.create({
      data: {
        userId,
        institutionId: callerInstitutionId,
        branchId: req.user?.branchId || null,
        amount: authoritativeAmount,
        currency: 'EGP',
        status: 'PENDING',
        provider: normalizedProvider,
        providerOrderId: normalizedProviderOrderId,
        courseId,
      },
    });

    res.status(200).json({
      paymentId: payment.id,
      redirectUrl: intent.redirectUrl,
      clientSecret: intent.clientSecret,
      provider: providerName,
    });
  } catch (error: any) {
    res.status(500).json({ message: 'Payment creation failed', error: error.message });
  }
};

/**
 * POST /api/payments/webhook/:provider
 * Receives callbacks from payment providers
 */
export const handleWebhook = async (req: Request, res: Response) => {
  try {
    const { provider: providerName } = req.params;
    let provider: any;
    try {
      provider = getPaymentProvider(providerName);
    } catch {
      return res.status(400).json({ message: 'Unknown payment provider', verified: false });
    }

    const bodyObj = req.body && typeof req.body === 'object' ? req.body : {};
    const payload = {
      ...bodyObj,
      rawBody: (req as any).rawBody,
      signature: req.headers['stripe-signature'] || req.headers['x-paymob-hmac'],
      hmac: req.query?.hmac || bodyObj.hmac,
    };

    let verification: any;
    try {
      verification = await provider.verifyPayment(payload);
    } catch (verifyErr: any) {
      if (verifyErr?.code === 'MISSING_PROVIDER_SECRET') {
        return res.status(503).json({ message: 'Payment provider verification is not configured', code: 'MISSING_PROVIDER_SECRET' });
      }
      return res.status(400).json({ message: 'Invalid webhook signature', verified: false });
    }

    // SEC-03: Strictly require explicit cryptographic verification (`signatureValid === true`) before ANY DB mutation
    if (verification.signatureValid !== true) {
      return res.status(400).json({ message: 'Invalid webhook signature', verified: false });
    }

    const lockNamespace = providerName.toLowerCase() === 'stripe' ? 'stripe-pay:' : 'pay:';
    const isVerifiedPaid = verification.success === true && (!verification.paymentState || verification.paymentState === 'PAID');

    if (isVerifiedPaid) {
      if (!verification.providerOrderId) {
        return res.status(400).json({ message: 'Missing provider order identifier', verified: false });
      }
      const lockKey = `${lockNamespace}${verification.providerOrderId}`;
      const lookupIds = Array.from(new Set([
        verification.providerOrderId,
        verification.metadata?.paymentIntentId,
        verification.metadata?.checkoutSessionId,
        verification.metadata?.merchantRefNumber,
      ].filter((v): v is string => typeof v === 'string' && v.trim().length > 0)));
      // Update payment status using an atomic transaction + advisory lock (idempotent; only transitions PENDING -> COMPLETED)
      await (db as any).$transaction(async (tx: any) => {
        if (typeof tx.$executeRaw === 'function') {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
        }
        // Phase 1.12 (PAY-01): model Payment has no Prisma `course` relation — query Payment without `include: { course: true }`
        // and fetch Course separately so real Prisma Client never throws PrismaClientValidationError.
        const payment = await tx.payment.findFirst({
          where: {
            provider: providerName.toLowerCase(),
            ...(lookupIds.length > 1
              ? { providerOrderId: { in: lookupIds } }
              : { providerOrderId: verification.providerOrderId }),
          },
        });

        if (!payment) {
          return;
        }
        // Scope to matching provider when recorded
        if (payment.provider && String(payment.provider).toLowerCase() !== providerName.toLowerCase()) {
          return;
        }
        // Reject cross-institution payment-to-course mismatch (authoritative Course lookup)
        const linkedCourse = payment.courseId && tx.course && typeof tx.course.findUnique === 'function'
          ? await tx.course.findUnique({ where: { id: payment.courseId }, select: { id: true, institutionId: true } })
          : payment.course;
        if (linkedCourse?.institutionId && payment.institutionId && linkedCourse.institutionId !== payment.institutionId) {
          await tx.payment.updateMany({ where: { id: payment.id, status: 'PENDING' }, data: { status: 'FAILED' } });
          return;
        }
        // Phase 1.10 (SEC-03): Recovery path — if payment was already marked COMPLETED (e.g. by analytics-service
        // or before a transient enrollment failure), idempotently ensure CourseEnrollment exists without
        // duplicating any financial effect. Never resurrect FAILED payments.
        if (payment.status === 'COMPLETED') {
          if (payment.courseId) {
            await tx.courseEnrollment.upsert({
              where: {
                studentId_courseId: {
                  studentId: payment.userId,
                  courseId: payment.courseId,
                },
              },
              update: {},
              create: {
                studentId: payment.userId,
                courseId: payment.courseId,
              },
            });
          }
          return;
        }
        if (payment.status !== 'PENDING') {
          return;
        }

        // Phase 1.8 (SEC-03): Exact minor-unit validation — reject underpayment, overpayment,
        // invalid fractional precision, and missing or mismatched currency (fail closed).
        const expectedMinor = parseExactMinorUnits(payment.amount);
        const paidMinor = parseExactMinorUnits(verification.amount);
        const expectedCurrency = String(payment.currency || 'EGP').trim().toUpperCase();
        const paidCurrency = typeof verification.currency === 'string' && verification.currency.trim()
          ? verification.currency.trim().toUpperCase()
          : '';

        if (
          expectedMinor === null ||
          paidMinor === null ||
          !paidCurrency ||
          paidMinor !== expectedMinor ||
          paidCurrency !== expectedCurrency
        ) {
          console.error(`🚨 Payment amount/currency integrity failure: expected ${expectedMinor} ${expectedCurrency} minor units, got ${paidMinor} ${paidCurrency || '(missing)'}`);
          await tx.payment.updateMany({
            where: { id: payment.id, status: 'PENDING' },
            data: { status: 'FAILED' },
          });
          return;
        }

        const updated = await tx.payment.updateMany({
          where: { id: payment.id, status: 'PENDING' },
          data: { status: 'COMPLETED' },
        });
        if (!updated || updated.count !== 1) {
          return;
        }

        // Auto-enroll student in the course
        if (payment.courseId) {
          await tx.courseEnrollment.upsert({
            where: {
              studentId_courseId: {
                studentId: payment.userId,
                courseId: payment.courseId,
              },
            },
            update: {},
            create: {
              studentId: payment.userId,
              courseId: payment.courseId,
            },
          });
        }
      });

      res.status(200).json({ received: true, verified: true });
    } else if (verification.providerOrderId) {
      const stateUpper = String(verification.paymentState || '').trim().toUpperCase();
      const lockKey = `${lockNamespace}${verification.providerOrderId}`;
      const lookupIds = Array.from(new Set([
        verification.providerOrderId,
        verification.metadata?.paymentIntentId,
        verification.metadata?.checkoutSessionId,
        verification.metadata?.merchantRefNumber,
      ].filter((v): v is string => typeof v === 'string' && v.trim().length > 0)));

      // Phase 2.6.1 (C-4 / POLICY 07): Verified REFUNDED, VOIDED, or CHARGEBACK revokes ONLY
      // the affected course enrollment idempotently, preserving unrelated enrollments and account status.
      if (stateUpper === 'REFUNDED' || stateUpper === 'VOIDED' || stateUpper === 'CHARGEBACK') {
        await (db as any).$transaction(async (tx: any) => {
          if (typeof tx.$executeRaw === 'function') {
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
          }
          const existing = await tx.payment.findFirst({
            where: {
              provider: providerName.toLowerCase(),
              ...(lookupIds.length > 1
                ? { providerOrderId: { in: lookupIds } }
                : { providerOrderId: verification.providerOrderId }),
            },
          });
          if (!existing) return;
          if (existing.provider && String(existing.provider).toLowerCase() !== providerName.toLowerCase()) {
            return;
          }
          // Idempotent: already refunded -> no duplicate mutation
          if (existing.status === 'REFUNDED') {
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
          }
        });
        return res.status(200).json({ received: true, verified: true, state: 'REFUNDED' });
      }

      // Phase 1.10 adversarial fix: ONLY transition PENDING -> FAILED on an EXPLICIT terminal 'FAILED' state.
      if (stateUpper && stateUpper !== 'FAILED') {
        return res.status(200).json({ received: true, verified: true, state: stateUpper });
      }
      if (!stateUpper) {
        return res.status(200).json({ received: true, verified: true, state: 'UNKNOWN' });
      }
      const failLookupIds = lookupIds;
      // Cryptographically verified terminal failure callback — acquire the SAME advisory lock, verify provider match,
      // and atomically transition PENDING -> FAILED only (never downgrade COMPLETED or fail another provider's order).
      await (db as any).$transaction(async (tx: any) => {
        if (typeof tx.$executeRaw === 'function') {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
        }
        const existing = await tx.payment.findFirst({
          where: failLookupIds.length > 1
            ? { provider: providerName.toLowerCase(), providerOrderId: { in: failLookupIds } }
            : { provider: providerName.toLowerCase(), providerOrderId: verification.providerOrderId },
        });
        if (existing) {
          if (existing.provider && String(existing.provider).toLowerCase() !== providerName.toLowerCase()) {
            return;
          }
          if (existing.status === 'PENDING') {
            await tx.payment.updateMany({
              where: { id: existing.id, status: 'PENDING' },
              data: { status: 'FAILED' },
            });
          }
          return;
        }
        // Fallback for unit-test mocks that only stub updateMany without findFirst
        await tx.payment.updateMany({
          where: { provider: providerName.toLowerCase(), providerOrderId: verification.providerOrderId, status: 'PENDING' },
          data: { status: 'FAILED' },
        });
      });
      res.status(200).json({ received: true, verified: true });
    } else {
      res.status(200).json({ received: true, verified: true });
    }
  } catch (error: any) {
    console.error('Webhook processing error:', error);
    res.status(500).json({ message: 'Webhook failed' });
  }
};

/**
 * GET /api/payments/providers
 * Returns list of configured payment providers
 */
export const getProviders = (_req: Request, res: Response) => {
  res.json({ providers: listAvailableProviders() });
};

/**
 * GET /api/payments/history
 * Returns payment history for the authenticated user
 */
export const getPaymentHistory = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ message: 'Unauthorized' });

    const callerInstitutionId = (req as any).tenantContext?.institutionId || req.user?.institutionId;
    const payments = await (db as any).payment.findMany({
      where: callerInstitutionId ? { userId, institutionId: callerInstitutionId } : { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    res.json(payments);
  } catch (error: any) {
    res.status(500).json({ message: 'Failed to fetch payments', error: error.message });
  }
};
