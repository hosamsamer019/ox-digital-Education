import { Response } from 'express';
import { db } from '../../../../../packages/database/src/index.js';
import { AuthRequest, isAuthorizedPrimaryManager } from '../../middlewares/auth.middleware.js';
import { resolveAccountingReportScope, resolveDateRangeFilter } from '../../utils/accountingScope.util.js';
import { NotificationEventService } from '../../services/notificationEvent.service.js';
import { persistReceiptPdf } from '../../services/receiptPdf.service.js';
import { MonthlyFeeAccessControlService } from '../../services/monthlyFeeAccessControl.service.js';
import { logger } from '@shared/utils';
import crypto from 'crypto';

/**
 * Phase 2.6.3A (H-2.2): Allocate a sequential, collision-resistant receipt number using the
 * database-backed BranchReceiptCounter inside the active transaction (replaces Math.random()).
 * Format: REC-YYYYMMDD-00001 (or CSPRNG fallback if branch counter is unavailable in unit mocks).
 */
export async function allocateReceiptNumber(tx: any, branchId: string): Promise<string> {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  if (typeof tx?.branchReceiptCounter?.upsert === 'function' && branchId) {
    const counter = await tx.branchReceiptCounter.upsert({
      where: { branchId },
      update: { lastSequence: { increment: 1 } },
      create: { branchId, lastSequence: 1 }
    });
    if (counter && typeof counter.lastSequence === 'number') {
      const seqStr = String(counter.lastSequence).padStart(5, '0');
      return `REC-${dateStr}-${seqStr}`;
    }
  }
  return `REC-${dateStr}-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
}

/**
 * POST /api/accounting/collections
 * Record a student fee collection (single or mixed payment methods)
 */
export const createCollection = async (req: AuthRequest, res: Response) => {
  try {
    const institutionId = req.user?.institutionId || req.tenantContext?.institutionId;
    const branchId = req.user?.branchId || req.tenantContext?.branchId;
    const cashierUserId = req.user?.userId;
    const userRole = (req.user?.role || '').toUpperCase();

    if (!institutionId || !cashierUserId) {
      return res.status(401).json({ message: 'Unauthorized: Missing tenant or user identity' });
    }

    if (userRole !== 'ACCOUNTANT' && !isAuthorizedPrimaryManager(req.user)) {
      return res.status(403).json({ message: 'Forbidden: Insufficient permissions to record collections' });
    }

    const {
      studentId,
      cashboxId,
      amount,
      currency = 'EGP',
      tenders = [],
      payerUserId,
      payerName,
      payerPhone,
      notes,
      idempotencyKey
    } = req.body;

    const numAmount = Number(amount);
    if (!studentId || amount === undefined || amount === null || !Number.isFinite(numAmount) || numAmount <= 0) {
      return res.status(400).json({ message: 'Invalid payload: studentId and finite positive amount are required' });
    }

    // Phase 2.6.3A (H-2.1): Idempotency verification + payload-hash conflict check is performed
    // atomically inside db.$transaction under pg_advisory_xact_lock BEFORE receipt allocation.

    // Verify student exists and belongs to institution
    const student = await db.user.findFirst({
      where: {
        id: studentId,
        institutionId: institutionId as string,
        deletedAt: null
      },
      select: { id: true, name: true, phone: true, parentId: true, branchId: true }
    });

    if (!student) {
      return res.status(404).json({ message: 'Student not found in this institution' });
    }

    // Critical Fix C: Strict Branch Isolation for Accountants
    if (userRole === 'ACCOUNTANT') {
      const accountantBranchId = req.user?.branchId;
      if (!accountantBranchId) {
        return res.status(403).json({
          success: false,
          error: 'ACCOUNTANT_BRANCH_UNASSIGNED',
          message: 'Forbidden: Accountant is not assigned to any branch.'
        });
      }
      if (!student.branchId || student.branchId !== accountantBranchId) {
        return res.status(403).json({
          success: false,
          error: 'CROSS_BRANCH_ACCESS_DENIED',
          message: 'Forbidden: Accountants cannot record collections for unassigned students or students in other branches.'
        });
      }
    }

    const targetBranchId = userRole === 'ACCOUNTANT'
      ? (req.user?.branchId as string)
      : (branchId || student.branchId || (await db.branch.findFirst({
          where: { institutionId: institutionId as string, isDefault: true }
        }))?.id);

    if (!targetBranchId) {
      return res.status(400).json({ message: 'No valid branch resolved for collection' });
    }

    const ALLOWED_TENDER_METHODS = new Set(['CASH', 'POS_CARD', 'BANK_TRANSFER', 'CHEQUE', 'OTHER']);

    // Validate tenders or default to single tender
    let normalizedTenders: Array<{
      tenderType: 'CASH' | 'POS_CARD' | 'BANK_TRANSFER' | 'CHEQUE' | 'OTHER';
      amount: number;
      cashboxId?: string | null;
      posTerminalId?: string | null;
      posAuthCode?: string | null;
      cardLastFour?: string | null;
      bankReferenceNumber?: string | null;
    }> = [];

    if (Array.isArray(tenders) && tenders.length > 0) {
      normalizedTenders = tenders.map((t: any) => ({
        tenderType: String(t.tenderType || t.method || 'CASH').trim().toUpperCase() as any,
        amount: Number(t.amount),
        cashboxId: t.cashboxId || null,
        posTerminalId: t.posTerminalId || null,
        posAuthCode: t.posAuthCode || null,
        cardLastFour: t.cardLastFour || null,
        bankReferenceNumber: t.bankReferenceNumber || null
      }));
    } else {
      normalizedTenders = [{
        tenderType: String(req.body.paymentMethod || 'CASH').trim().toUpperCase() as any,
        amount: numAmount,
        cashboxId: cashboxId || null
      }];
    }

    // Reject unsupported or malformed tender methods
    const invalidMethodTender = normalizedTenders.find(t => !ALLOWED_TENDER_METHODS.has(t.tenderType));
    if (invalidMethodTender) {
      return res.status(400).json({
        success: false,
        error: 'INVALID_TENDER_METHOD',
        message: `Unsupported payment tender method: '${invalidMethodTender.tenderType}'. Allowed methods: CASH, POS_CARD, BANK_TRANSFER, CHEQUE, OTHER.`
      });
    }

    // Reject negative, zero, or non-finite tender amounts
    const invalidTender = normalizedTenders.find(t => !Number.isFinite(t.amount) || t.amount <= 0);
    if (invalidTender) {
      return res.status(400).json({
        success: false,
        error: 'INVALID_TENDER_AMOUNT',
        message: 'Every tender amount must be a finite positive number greater than 0.'
      });
    }

    // Verify sum of tenders equals total amount
    const tendersSum = normalizedTenders.reduce((sum, t) => sum + t.amount, 0);
    if (Math.abs(tendersSum - numAmount) > 0.01) {
      return res.status(400).json({
        message: `Tenders total (${tendersSum}) does not match collection amount (${numAmount})`
      });
    }

    // Check cashbox requirements if any tender is CASH
    const cashTenders = normalizedTenders.filter(t => t.tenderType === 'CASH');
    let resolvedCashbox: any = null;

    if (cashTenders.length > 0) {
      const explicitCashboxIds = Array.from(
        new Set([cashboxId, ...cashTenders.map(t => t.cashboxId)].filter(Boolean) as string[])
      );

      if (explicitCashboxIds.length > 1) {
        return res.status(400).json({
          success: false,
          error: 'MULTIPLE_CASHBOXES_NOT_SUPPORTED',
          message: 'All cash tenders in a single collection must target the same branch cashbox.'
        });
      }

      const targetCashboxId = explicitCashboxIds[0];
      if (targetCashboxId) {
        resolvedCashbox = await db.cashbox.findFirst({
          where: {
            id: targetCashboxId,
            institutionId: institutionId as string,
            branchId: targetBranchId,
            status: 'ACTIVE',
            deletedAt: null
          }
        });
      } else {
        // Fallback: find first active cashbox for branch
        resolvedCashbox = await db.cashbox.findFirst({
          where: { institutionId: institutionId as string, branchId: targetBranchId, status: 'ACTIVE', deletedAt: null }
        });
      }

      if (!resolvedCashbox) {
        return res.status(400).json({
          message: 'An active cashbox belonging to the target branch is required to receive cash payments'
        });
      }
    }

    // Phase 2.6.3A (H-2.1, H-2.2, L-03):
    // 1. Check idempotencyKey + payload hash conflict BEFORE allocating receipt number or crediting Cashbox.
    // 2. Allocate sequential receipt number inside transaction (no Math.random()).
    // 3. Defer Cashbox credit & StudentObligation allocation when recorded by ACCOUNTANT until Primary Manager approval.
    const requestHash = crypto
      .createHash('sha256')
      .update(JSON.stringify({ studentId, amount: numAmount, currency, tenders: normalizedTenders, cashboxId: cashboxId || null }))
      .digest('hex');

    const txResult: any = await db.$transaction(async (tx) => {
      if (idempotencyKey) {
        if (typeof (tx as any).$executeRaw === 'function') {
          const lockKey = `collection:idemp:${institutionId}:${idempotencyKey}`;
          await (tx as any).$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
        }
        const existingIdempotency = await tx.financialIdempotencyRecord.findUnique({
          where: {
            institutionId_idempotencyKey: {
              institutionId: institutionId as string,
              idempotencyKey
            }
          }
        });
        if (existingIdempotency) {
          if (existingIdempotency.requestHash && existingIdempotency.requestHash !== requestHash) {
            return {
              idempotencyConflict: true,
              statusCode: 409,
              responsePayload: {
                success: false,
                error: 'IDEMPOTENCY_KEY_PAYLOAD_MISMATCH',
                message: 'Idempotency key was already used with a different collection payload'
              }
            };
          }
          return {
            idempotentHit: true,
            statusCode: existingIdempotency.statusCode,
            responsePayload: existingIdempotency.responsePayload
          };
        }
      }

      const receiptNumber = await allocateReceiptNumber(tx, targetBranchId);

      // 1. Process Cashbox increment ONLY when recorded directly by Primary Manager
      // (L-03: Accountant-recorded collections defer Cashbox credit until approveCollection)
      const totalCash = cashTenders.reduce((sum, t) => sum + t.amount, 0);
      if (totalCash > 0 && resolvedCashbox && userRole !== 'ACCOUNTANT') {
        const updatedCashbox = await tx.cashbox.update({
          where: { id: resolvedCashbox.id },
          data: {
            currentBalance: { increment: totalCash }
          }
        });

        await tx.cashboxTransaction.create({
          data: {
            institutionId: institutionId as string,
            branchId: targetBranchId,
            cashboxId: resolvedCashbox.id,
            type: 'COLLECTION',
            amount: totalCash,
            balanceAfter: updatedCashbox.currentBalance,
            businessDate: new Date().toISOString().slice(0, 10),
            actorUserId: cashierUserId,
            actorRole: (userRole as any) || 'PRIMARY_MANAGER',
            referenceType: 'COLLECTION',
            notes: `Receipt #${receiptNumber} - Student: ${student.name}`,
            status: 'POSTED'
          }
        });
      }

      // 2. Create Collection Record
      const collection = await tx.collection.create({
        data: {
          institutionId: institutionId as string,
          branchId: targetBranchId,
          cashboxId: resolvedCashbox ? resolvedCashbox.id : null,
          cashierUserId,
          studentId,
          receiptNumber,
          amountCollected: numAmount,
          allocatedAmount: 0,
          unallocatedAmount: numAmount,
          paymentMethod: normalizedTenders.length === 1 ? normalizedTenders[0].tenderType : 'OTHER',
          status: userRole === 'ACCOUNTANT' ? 'PENDING_APPROVAL' : 'COLLECTED',
          notes: notes || null,
          payerUserId: payerUserId || null,
          payerName: payerName || null,
          payerPhone: payerPhone || null,
          receiptPdfUrl: `/api/accounting/receipts/${receiptNumber}/pdf`
        }
      });

      // 3. Create Collection Tenders
      for (const tender of normalizedTenders) {
        await tx.collectionTender.create({
          data: {
            collectionId: collection.id,
            tenderType: tender.tenderType,
            amount: tender.amount,
            cashboxId: tender.tenderType === 'CASH' && resolvedCashbox ? resolvedCashbox.id : null,
            posTerminalId: tender.posTerminalId || null,
            posAuthCode: tender.posAuthCode || null,
            cardLastFour: tender.cardLastFour || null,
            bankReferenceNumber: tender.bankReferenceNumber || null
          }
        });
      }

      // 4. Phase 2.6.1 (POLICY 03 / C-2): Defer FIFO obligation allocation when recorded by ACCOUNTANT
      // so background monthlyFeeRestriction.scheduler cannot reactivate a student prior to Primary Manager approval.
      // Obligations are allocated atomically upon Primary Manager approval (POST /collections/:id/approve).
      let remainingToAllocate = userRole === 'ACCOUNTANT' ? 0 : numAmount;
      let totalAllocated = 0;

      const pendingObligations = await tx.studentObligation.findMany({
        where: {
          studentId,
          institutionId: institutionId as string,
          status: { in: ['PENDING', 'PARTIALLY_PAID', 'OVERDUE'] }
        },
        orderBy: { dueDate: 'asc' }
      });

      for (const obligation of pendingObligations) {
        if (remainingToAllocate <= 0) break;

        const due = Number(obligation.amountDue);
        const collected = Number(obligation.amountCollected);
        const unpaid = due - collected;

        if (unpaid <= 0) continue;

        const allocationForThis = Math.min(remainingToAllocate, unpaid);

        await tx.collectionAllocation.create({
          data: {
            idempotencyKey: `ALLOC_${collection.id}_${obligation.id}`,
            institutionId: institutionId as string,
            branchId: targetBranchId,
            studentId,
            agreementId: obligation.agreementId,
            collectionId: collection.id,
            obligationId: obligation.id,
            amount: allocationForThis,
            allocatedByUserId: cashierUserId,
            status: 'ACTIVE',
            notes: `Auto-allocated from receipt #${receiptNumber}`
          }
        });

        const newCollected = collected + allocationForThis;
        const newStatus = newCollected >= due ? 'FULFILLED' : 'PARTIALLY_PAID';

        await tx.studentObligation.update({
          where: { id: obligation.id },
          data: {
            amountCollected: newCollected,
            status: newStatus
          }
        });

        remainingToAllocate -= allocationForThis;
        totalAllocated += allocationForThis;
      }

      // Update collection with final allocated & unallocated amounts
      const updatedCollection = await tx.collection.update({
        where: { id: collection.id },
        data: {
          allocatedAmount: totalAllocated,
          unallocatedAmount: numAmount - totalAllocated
        },
        include: {
          tenders: true,
          allocations: true,
          student: { select: { id: true, name: true, phone: true } },
          cashier: { select: { id: true, name: true } }
        }
      });

      // 5. Ensure Student Financial Account exists
      let financialAccount = await tx.studentFinancialAccount.findFirst({
        where: { institutionId: institutionId as string, studentId }
      });
      if (!financialAccount) {
        financialAccount = await tx.studentFinancialAccount.create({
          data: {
            institutionId: institutionId as string,
            studentId,
            accountNumber: `AR-${studentId.slice(0, 8).toUpperCase()}`,
            currency,
            status: 'ACTIVE'
          }
        });
      }

      // 6. Phase 2.6.1 (H-2): Atomic FinancialAuditEvent for collection recording
      await tx.financialAuditEvent.create({
        data: {
          institutionId: institutionId as string,
          branchId: targetBranchId,
          actorUserId: cashierUserId,
          actorRole: (userRole as any) || 'ACCOUNTANT',
          targetEntity: 'Collection',
          targetEntityId: updatedCollection.id,
          eventType: userRole === 'ACCOUNTANT' ? 'COLLECTION_RECORDED_PENDING_APPROVAL' : 'COLLECTION_RECORDED',
          newState: {
            receiptNumber,
            studentId,
            amountCollected: numAmount,
            allocatedAmount: totalAllocated,
            unallocatedAmount: numAmount - totalAllocated,
            requiresManagerApproval: userRole === 'ACCOUNTANT'
          },
          metadata: { reason: notes || `Collection #${receiptNumber} recorded` }
        }
      });

      // 7. Save Idempotency response atomically inside the same transaction
      if (idempotencyKey) {
        await tx.financialIdempotencyRecord.create({
          data: {
            institutionId: institutionId as string,
            idempotencyKey,
            requestHash,
            operationType: 'COLLECTION_INTAKE',
            responsePayload: updatedCollection as any,
            statusCode: 201,
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
          }
        });
      }

      return { idempotentHit: false, collection: updatedCollection };
    });

    if (txResult?.idempotencyConflict || txResult?.idempotentHit) {
      return res.status(txResult.statusCode).json(txResult.responsePayload);
    }

    const result = txResult.collection;

    // Lookup any teachers assigned to this student for enrollment clearance notifications
    const enrollments = await db.courseEnrollment.findMany({
      where: { studentId },
      include: { course: { select: { teacherId: true } } }
    });
    const teacherIds = Array.from(new Set(enrollments.map(e => e.course?.teacherId).filter(Boolean))) as string[];

    // Dispatch Central In-App Notifications
    // Phase 2.6.1 (POLICY 03 / C-2) & Phase 2.6.3A (L-03):
    // Accountant payment entry MUST NEVER unilaterally activate a student, persist an immutable
    // "CONFIRMED" PDF receipt, or emit a final payment-confirmed notification before Primary Manager approval.
    const requiresManagerApproval = userRole === 'ACCOUNTANT';

    let pdfPersisted = false;
    if (!requiresManagerApproval) {
      await NotificationEventService.onCollectionConfirmed({
        institutionId: institutionId as string,
        branchId: targetBranchId,
        collectionId: result.id,
        receiptNumber: result.receiptNumber,
        studentId: student.id,
        studentName: student.name,
        totalAmount: numAmount,
        currency,
        payerName: payerName || student.name,
        cashierId: cashierUserId,
        cashierName: req.user?.email || 'Primary Manager',
        teacherIds
      });

      // Permanently persist the original binary PDF receipt to durable disk storage
      try {
        const fullReceipt: any = await db.collection.findUnique({
          where: { id: result.id },
          include: {
            institution: { select: { id: true, name: true, code: true } },
            branch: { select: { id: true, name: true, code: true } },
            student: { select: { id: true, name: true, phone: true, academicLevel: true } },
            cashier: { select: { id: true, name: true, email: true } },
            cashbox: { select: { id: true, name: true, code: true } },
            tenders: true,
            allocations: { include: { obligation: true } }
          }
        });
        if (fullReceipt) {
          await persistReceiptPdf(fullReceipt);
          pdfPersisted = true;
        }
      } catch (pdfErr: any) {
        logger.error(`[Accounting] Failed to persist original PDF receipt: ${pdfErr.message}`);
      }

      if (pdfPersisted) {
        await NotificationEventService.onReceiptReady({
          institutionId: institutionId as string,
          branchId: targetBranchId,
          collectionId: result.id,
          receiptNumber: result.receiptNumber,
          studentId: student.id,
          receiptPdfUrl: `/api/accounting/receipts/${result.id}/pdf`,
          totalAmount: numAmount,
          currency
        });
      }
    }

    if (!requiresManagerApproval && isAuthorizedPrimaryManager(req.user)) {
      try {
        await MonthlyFeeAccessControlService.evaluateStudentFinancialAccess(
          student.id,
          new Date(),
          'FULL_COLLECTION_REACTIVATION'
        );
      } catch (evalErr: any) {
        logger.error(`[Accounting] Error evaluating student financial access after collection: ${evalErr.message}`);
      }
    }

    return res.status(201).json({
      success: true,
      message: requiresManagerApproval
        ? 'Collection recorded and pending Primary Manager approval before student activation'
        : 'Collection recorded successfully',
      requiresManagerApproval,
      collection: result
    });
  } catch (error: any) {
    logger.error(`[Accounting] Error recording collection: ${error.message}`);
    return res.status(500).json({ message: 'Error recording collection', error: error.message });
  }
};

/**
 * GET /api/accounting/collections
 * List collections with strict server-side branch scoping, reversed-receipt exclusion, date range validation, and summary totals
 */
export const listCollections = async (req: AuthRequest, res: Response) => {
  try {
    const scope = await resolveAccountingReportScope(req);
    if (!scope.ok) {
      return res.status(scope.status || 403).json({ message: scope.message });
    }

    const dateRange = resolveDateRangeFilter(req);
    if (!dateRange.ok) {
      return res.status(dateRange.status || 400).json({ message: dateRange.message });
    }

    const {
      studentId,
      cashboxId,
      status,
      includeReversed,
      receiptNumber,
      page = '1',
      limit = '50'
    } = req.query;

    const pageNum = Math.max(1, parseInt(page as string, 10) || 1);
    const limitNum = Math.min(200, Math.max(1, parseInt(limit as string, 10) || 50));
    const skip = (pageNum - 1) * limitNum;

    const where: any = { institutionId: scope.institutionId };

    // Strict server-side branch isolation (mandatory for ACCOUNTANT, optional validated filter for PRIMARY_MANAGER)
    if (scope.branchId) {
      where.branchId = scope.branchId;
    }

    if (studentId) where.studentId = studentId as string;
    if (cashboxId) where.cashboxId = cashboxId as string;
    if (receiptNumber) where.receiptNumber = { contains: receiptNumber as string, mode: 'insensitive' };

    // Exclude reversed/voided/cancelled receipts from active collection reports and totals by default
    const wantsReversedAudit = includeReversed === 'true' || String(status || '').toUpperCase() === 'REVERSED';
    if (wantsReversedAudit) {
      if (status) {
        where.status = String(status).toUpperCase() as any;
      }
    } else {
      where.status = 'COLLECTED';
    }

    if (dateRange.startDate || dateRange.endDate) {
      where.collectedAt = {};
      if (dateRange.startDate) where.collectedAt.gte = dateRange.startDate;
      if (dateRange.endDate) where.collectedAt.lte = dateRange.endDate;
    }

    const [collections, total, aggregateTotals, branchInfo] = await Promise.all([
      db.collection.findMany({
        where,
        orderBy: { collectedAt: 'desc' },
        skip,
        take: limitNum,
        include: {
          branch: { select: { id: true, name: true, code: true } },
          student: { select: { id: true, name: true, phone: true } },
          cashier: { select: { id: true, name: true, email: true } },
          cashbox: { select: { id: true, name: true, code: true } },
          tenders: true,
          allocations: {
            include: {
              obligation: true
            }
          }
        }
      }),
      db.collection.count({ where }),
      db.collection.aggregate({
        where,
        _sum: { amountCollected: true },
        _count: { id: true }
      }),
      scope.branchId
        ? db.branch.findUnique({ where: { id: scope.branchId }, select: { id: true, name: true, code: true } })
        : Promise.resolve(null)
    ]);

    const totalAmount = Number(aggregateTotals._sum.amountCollected || 0);

    return res.json({
      collections,
      branchScope: branchInfo || { id: 'ALL', name: 'جميع فروع المؤسسة', code: 'ALL' },
      summary: {
        totalCount: aggregateTotals._count.id,
        totalAmount,
        currency: 'EGP',
        excludesReversed: !wantsReversedAudit
      },
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.ceil(total / limitNum)
      }
    });
  } catch (error: any) {
    logger.error(`[Accounting] Error listing collections: ${error.message}`);
    return res.status(500).json({ message: 'Error listing collections', error: error.message });
  }
};

/**
 * GET /api/accounting/collections/:id
 * Fetch single collection with detailed breakdown
 */
export const getCollectionById = async (req: AuthRequest, res: Response) => {
  try {
    const institutionId = req.user?.institutionId || req.tenantContext?.institutionId;
    if (!institutionId) {
      return res.status(401).json({ message: 'Unauthorized: Missing tenant identity' });
    }

    const { id } = req.params;

    const collection = await db.collection.findFirst({
      where: { id, institutionId: institutionId as string },
      include: {
        student: { select: { id: true, name: true, phone: true, parentId: true } },
        cashier: { select: { id: true, name: true, email: true } },
        cashbox: { select: { id: true, name: true, code: true } },
        payer: { select: { id: true, name: true, phone: true } },
        tenders: true,
        allocations: {
          include: {
            obligation: true
          }
        }
      }
    });

    if (!collection) {
      return res.status(404).json({ message: 'Collection not found' });
    }

    const userRole = (req.user?.role || '').toUpperCase();
    const currentUserId = req.user?.userId;

    if (userRole === 'PARENT') {
      if (collection.student?.parentId !== currentUserId) {
        return res.status(403).json({ message: 'Forbidden: Cannot access collections of non-linked students' });
      }
    } else if (['STUDENT', 'ONLINE_STUDENT', 'CENTER_STUDENT'].includes(userRole)) {
      if (collection.studentId !== currentUserId) {
        return res.status(403).json({ message: 'Forbidden: Cannot access collections of other students' });
      }
    } else if (userRole === 'ACCOUNTANT') {
      const accountantBranchId = req.user?.branchId;
      if (!accountantBranchId) {
        return res.status(403).json({
          success: false,
          error: 'ACCOUNTANT_BRANCH_UNASSIGNED',
          message: 'Forbidden: Accountant is not assigned to any branch.'
        });
      }
      if (collection.branchId !== accountantBranchId) {
        return res.status(403).json({
          success: false,
          error: 'CROSS_BRANCH_ACCESS_DENIED',
          message: 'Forbidden: Branch accountants can only access collections of their assigned branch.'
        });
      }
    }

    return res.json(collection);
  } catch (error: any) {
    return res.status(500).json({ message: 'Error fetching collection', error: error.message });
  }
};

/**
 * POST /api/accounting/collections/:id/reversal-request
 * Submit a refund/reversal request for a collection
 */
export const requestReversal = async (req: AuthRequest, res: Response) => {
  try {
    const institutionId = req.user?.institutionId || req.tenantContext?.institutionId;
    const requesterId = req.user?.userId;
    const { id } = req.params;
    const { reason, amount } = req.body;

    if (!institutionId || !requesterId) {
      return res.status(401).json({ message: 'Unauthorized: Missing tenant or user identity' });
    }

    // Phase 2.6.1 (POLICY 05 / H-1): Strict SoD direction: ACCOUNTANT requests reversal -> PRIMARY_MANAGER approves/rejects
    const requesterRole = (req.user?.role || '').toUpperCase();
    if (requesterRole !== 'ACCOUNTANT') {
      return res.status(403).json({
        success: false,
        error: 'ACCOUNTANT_REVERSAL_REQUEST_ONLY',
        message: 'Forbidden: Only an assigned branch Accountant may submit collection reversal requests.'
      });
    }

    const accountantBranchId = req.user?.branchId;
    if (!accountantBranchId) {
      return res.status(403).json({
        success: false,
        error: 'ACCOUNTANT_BRANCH_UNASSIGNED',
        message: 'Forbidden: Accountant is not assigned to any branch.'
      });
    }

    if (!reason || !reason.trim()) {
      return res.status(400).json({ message: 'Reversal reason is mandatory' });
    }

    const collection = await db.collection.findFirst({
      where: { id, institutionId: institutionId as string },
      include: { student: true }
    });

    if (!collection) {
      return res.status(404).json({ message: 'Collection not found' });
    }

    if (collection.branchId !== accountantBranchId) {
      return res.status(403).json({
        success: false,
        error: 'CROSS_BRANCH_ACCESS_DENIED',
        message: 'Forbidden: Accountants may only request reversals for collections in their assigned branch.'
      });
    }

    const refundAmount = amount !== undefined && amount !== null ? Number(amount) : Number(collection.amountCollected);
    if (!Number.isFinite(refundAmount) || refundAmount <= 0) {
      return res.status(400).json({
        success: false,
        error: 'INVALID_REVERSAL_AMOUNT',
        message: 'Reversal amount must be a finite positive number greater than 0.'
      });
    }

    // Phase 2.6.1 (H-2): Perform duplicate-reversal guard & adjustment creation atomically inside a transaction
    const reversalTx: any = await db.$transaction(async (tx) => {
      if (typeof (tx as any).$executeRaw === 'function') {
        const lockKey = `reversal:req:${collection.id}`;
        await (tx as any).$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
      }

      const existingReversals = await tx.financialAdjustment.findMany({
        where: {
          institutionId: institutionId as string,
          status: { in: ['PENDING_APPROVAL', 'APPROVED'] },
          reason: { contains: collection.id }
        }
      });

      const alreadyReversedOrPending = existingReversals.reduce((sum, r) => sum + Number(r.amount), 0);
      if (alreadyReversedOrPending + refundAmount > Number(collection.amountCollected)) {
        return {
          errorStatus: 400,
          errorMessage: `Requested reversal (${refundAmount} EGP) exceeds remaining eligible amount (${Number(collection.amountCollected) - alreadyReversedOrPending} EGP)`
        };
      }

      let account = await tx.studentFinancialAccount.findFirst({
        where: { institutionId: institutionId as string, studentId: collection.studentId }
      });
      if (!account) {
        account = await tx.studentFinancialAccount.create({
          data: {
            institutionId: institutionId as string,
            studentId: collection.studentId,
            accountNumber: `AR-${collection.studentId.slice(0, 8).toUpperCase()}`,
            currency: 'EGP',
            status: 'ACTIVE'
          }
        });
      }

      const adjustmentNumber = `ADJ-REF-${Date.now().toString().slice(-6)}-${crypto.randomInt(100, 999)}`;
      const taggedReason = `[REVERSAL:COLLECTION:${collection.id}:${collection.receiptNumber}] ${reason.trim()}`;

      const adj = await tx.financialAdjustment.create({
        data: {
          institutionId: institutionId as string,
          branchId: collection.branchId,
          accountId: account.id,
          studentId: collection.studentId,
          adjustmentNumber,
          type: 'REFUND_REQUEST',
          amount: refundAmount,
          reason: taggedReason,
          status: 'PENDING_APPROVAL',
          preparedById: requesterId
        }
      });

      await tx.financialAuditEvent.create({
        data: {
          institutionId: institutionId as string,
          branchId: collection.branchId,
          actorUserId: requesterId,
          actorRole: 'ACCOUNTANT',
          targetEntity: 'FinancialAdjustment',
          targetEntityId: adj.id,
          eventType: 'REVERSAL_REQUESTED',
          newState: { collectionId: collection.id, receiptNumber: collection.receiptNumber, amount: refundAmount },
          metadata: { reason: reason.trim() }
        }
      });

      return { adjustment: adj };
    });

    if (reversalTx.errorStatus) {
      return res.status(reversalTx.errorStatus).json({ message: reversalTx.errorMessage });
    }
    const adjustment = reversalTx.adjustment;

    // Dispatch Reversal Requested notification to Primary Managers
    await NotificationEventService.onReversalRequested({
      institutionId: institutionId as string,
      branchId: collection.branchId,
      adjustmentId: adjustment.id,
      collectionId: collection.id,
      receiptNumber: collection.receiptNumber,
      amount: refundAmount,
      currency: 'EGP',
      reason: reason.trim(),
      requestedById: requesterId,
      requestedByName: req.user?.email || 'Accountant'
    });

    return res.status(201).json({
      message: 'Reversal request submitted for Primary Manager approval',
      adjustment
    });
  } catch (error: any) {
    logger.error(`[Accounting] Error requesting reversal: ${error.message}`);
    return res.status(500).json({ message: 'Error submitting reversal request', error: error.message });
  }
};

/**
 * POST /api/accounting/reversals/:adjustmentId/review
 * Primary Manager review of reversal request (APPROVE or REJECT)
 */
export const reviewReversal = async (req: AuthRequest, res: Response) => {
  try {
    const institutionId = req.user?.institutionId || req.tenantContext?.institutionId;
    const reviewerId = req.user?.userId;
    const reviewerRole = (req.user?.role || '').toUpperCase();
    const { adjustmentId } = req.params;
    const { decision, notes } = req.body;

    if (!institutionId || !reviewerId) {
      return res.status(401).json({ message: 'Unauthorized: Missing tenant or user identity' });
    }

    // Phase 2.6.1 (POLICY 05 / H-1): Strictly canonical Primary Manager approves or rejects reversal requests.
    // Accountants CANNOT approve or reject reversal requests.
    if (!isAuthorizedPrimaryManager(req.user)) {
      return res.status(403).json({
        success: false,
        error: 'PRIMARY_MANAGER_REVERSAL_APPROVAL_ONLY',
        message: 'Forbidden: Only the canonical Primary Manager may approve or reject reversal requests.'
      });
    }

    if (!['APPROVE', 'REJECT'].includes(decision)) {
      return res.status(400).json({ message: 'Decision must be either APPROVE or REJECT' });
    }

    const adjustment = await db.financialAdjustment.findFirst({
      where: {
        id: adjustmentId,
        institutionId: institutionId as string,
        type: 'REFUND_REQUEST',
        status: 'PENDING_APPROVAL'
      },
      include: { student: true, preparedBy: true }
    });

    if (!adjustment) {
      return res.status(404).json({ message: 'Pending reversal adjustment not found' });
    }

    // MANDATORY AUDIT RULE: Enforce anti-self-approval
    if (adjustment.preparedById === reviewerId) {
      return res.status(403).json({
        success: false,
        error: 'SELF_APPROVAL_PROHIBITED',
        message: 'Forbidden: Self-approval of financial reversals is strictly prohibited by internal controls.'
      });
    }

    if (decision === 'REJECT') {
      const updated = await db.financialAdjustment.update({
        where: { id: adjustment.id },
        data: {
          status: 'REJECTED',
          approvedById: reviewerId,
          approvedAt: new Date()
        }
      });

      await NotificationEventService.onReversalDecision({
        institutionId: institutionId as string,
        adjustmentId: adjustment.id,
        collectionId: '',
        receiptNumber: adjustment.adjustmentNumber,
        amount: Number(adjustment.amount),
        currency: 'EGP',
        status: 'REJECTED',
        reviewedById: reviewerId,
        reviewedByName: req.user?.email || 'Accountant',
        studentId: adjustment.studentId,
        requesterId: adjustment.preparedById
      });

      return res.json({ message: 'Reversal request rejected', adjustment: updated });
    }

    // Execute atomic approval & compensation
    const result: any = await db.$transaction(async (tx) => {
      // 1. Extract collection ID from adjustment reason if tagged, or find latest confirmed collection for student
      let targetCollectionId: string | null = null;
      const match = adjustment.reason.match(/\[REVERSAL:COLLECTION:([a-f0-9\-]+):/i);
      if (match && match[1]) {
        targetCollectionId = match[1];
      }

      const collection: any = await tx.collection.findFirst({
        where: {
          institutionId: institutionId as string,
          ...(targetCollectionId ? { id: targetCollectionId } : { studentId: adjustment.studentId }),
          status: 'COLLECTED'
        },
        orderBy: { collectedAt: 'desc' },
        include: { tenders: true, allocations: true }
      });

      if (!collection) {
        throw new Error('Associated confirmed collection not found for reversal compensation');
      }

      // Phase 2.6.3A (H-2.3): Serialize concurrent partial/full reversals on the SAME parent Collection
      if (typeof (tx as any).$executeRaw === 'function') {
        const parentLockKey = `collection:reversal:${collection.id}`;
        await (tx as any).$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${parentLockKey}))`;
      }

      // Check remaining eligible reversal amount under parent-collection advisory lock
      const priorApproved = await tx.financialAdjustment.findMany({
        where: {
          institutionId: institutionId as string,
          status: 'APPROVED',
          reason: { contains: collection.id },
          id: { not: adjustment.id }
        }
      });
      const sumPrior = priorApproved.reduce((sum, r) => sum + Number(r.amount), 0);
      const refundAmount = Number(adjustment.amount);

      if (sumPrior + refundAmount > Number(collection.amountCollected)) {
        throw new Error(`Reversal amount exceeds remaining eligible collection balance`);
      }

      // 2. Atomically claim and mark adjustment approved (prevents concurrent double-approval)
      const claimResult = await tx.financialAdjustment.updateMany({
        where: { id: adjustment.id, institutionId: institutionId as string, status: 'PENDING_APPROVAL' },
        data: {
          status: 'APPROVED',
          approvedById: reviewerId,
          approvedAt: new Date()
        }
      });
      if (claimResult.count !== 1) {
        throw new Error('Reversal adjustment is no longer pending approval or was already processed');
      }
      const updatedAdj = await tx.financialAdjustment.findUnique({ where: { id: adjustment.id } });

      // 3. Log Financial Audit Event (Immutability audit trail)
      await tx.financialAuditEvent.create({
        data: {
          institutionId: institutionId as string,
          branchId: collection.branchId,
          eventType: 'COLLECTION_REVERSED',
          actorUserId: reviewerId,
          actorRole: (reviewerRole as any) || 'PRIMARY_MANAGER',
          targetEntity: 'Collection',
          targetEntityId: collection.id,
          oldState: {
            collectionId: collection.id,
            receiptNumber: collection.receiptNumber,
            amountCollected: Number(collection.amountCollected),
            status: collection.status
          },
          newState: {
            adjustmentId: adjustment.id,
            adjustmentNumber: adjustment.adjustmentNumber,
            reversalAmount: refundAmount,
            status: 'APPROVED'
          },
          metadata: {
            reason: adjustment.reason,
            reviewerId,
            approvedAt: new Date().toISOString()
          }
        }
      });

      // 4. Mark collection status as REVERSED when fully reversed while preserving original amounts and allocations for audit history
      if (sumPrior + refundAmount >= Number(collection.amountCollected) - 0.01) {
        await tx.collection.update({
          where: { id: collection.id },
          data: { status: 'REVERSED' }
        });
      }

      // 5. Compensating entry: Restore unpaid balance on student obligations
      const refundRatio = Math.min(1, refundAmount / Number(collection.amountCollected));
      for (const alloc of (collection.allocations || [])) {
        const allocReversalPortion = Math.round(Number(alloc.amount) * refundRatio * 100) / 100;
        if (allocReversalPortion > 0) {
          const ob = await tx.studentObligation.findUnique({ where: { id: alloc.obligationId } });
          if (ob) {
            const newCollected = Math.max(0, Number(ob.amountCollected) - allocReversalPortion);
            const newStatus = newCollected <= 0 ? 'PENDING' : 'PARTIALLY_PAID';
            await tx.studentObligation.update({
              where: { id: alloc.obligationId },
              data: {
                amountCollected: newCollected,
                status: newStatus
              }
            });
          }
        }
      }

      // 6. Deduct from cashbox via compensatory transaction ONLY if CASH was actually credited
      // (Phase 2.6.3A L-03/L-04: skip Cashbox debit if reversing an unapproved Accountant collection whose credit was deferred)
      const [pendingRecordEvt, approvedRecordEvt] = await Promise.all([
        typeof tx.financialAuditEvent?.findFirst === 'function'
          ? tx.financialAuditEvent.findFirst({
              where: { institutionId: institutionId as string, targetEntity: 'Collection', targetEntityId: collection.id, eventType: 'COLLECTION_RECORDED_PENDING_APPROVAL' },
              select: { id: true }
            })
          : Promise.resolve(null),
        typeof tx.financialAuditEvent?.findFirst === 'function'
          ? tx.financialAuditEvent.findFirst({
              where: { institutionId: institutionId as string, targetEntity: 'Collection', targetEntityId: collection.id, eventType: 'COLLECTION_APPROVED' },
              select: { id: true }
            })
          : Promise.resolve(null)
      ]);
      const wasCashboxCredited = !(pendingRecordEvt && !approvedRecordEvt);

      const cashTenders = (collection.tenders || []).filter((t: any) => t.tenderType === 'CASH');
      const totalCashInCollection = cashTenders.reduce((sum: number, t: any) => sum + Number(t.amount), 0);
      const cashToDeduct = Math.round(totalCashInCollection * refundRatio * 100) / 100;

      if (wasCashboxCredited && cashToDeduct > 0 && collection.cashboxId) {
        const cashboxDebit = await tx.cashbox.updateMany({
          where: {
            id: collection.cashboxId,
            institutionId: institutionId as string,
            branchId: collection.branchId,
            status: 'ACTIVE',
            deletedAt: null,
            currentBalance: { gte: cashToDeduct }
          },
          data: { currentBalance: { decrement: cashToDeduct } }
        });
        if (cashboxDebit.count !== 1) {
          const floorErr: any = new Error(`Insufficient active cashbox balance to deduct reversal amount (${cashToDeduct} EGP)`);
          floorErr.statusCode = 409;
          floorErr.errorCode = 'INSUFFICIENT_CASHBOX_BALANCE';
          throw floorErr;
        }
        const updatedCashbox = await tx.cashbox.findUnique({ where: { id: collection.cashboxId } });

        await tx.cashboxTransaction.create({
          data: {
            institutionId: institutionId as string,
            branchId: collection.branchId,
            cashboxId: collection.cashboxId,
            type: 'COLLECTION_REVERSED',
            amount: cashToDeduct,
            balanceAfter: updatedCashbox?.currentBalance ?? 0,
            businessDate: new Date().toISOString().slice(0, 10),
            actorUserId: reviewerId,
            actorRole: (reviewerRole as any) || 'ACCOUNTANT',
            referenceType: 'REVERSAL',
            referenceId: adjustment.id,
            notes: `Compensatory reversal entry for receipt #${collection.receiptNumber} via adjustment #${adjustment.adjustmentNumber}`,
            status: 'POSTED'
          }
        });
      }

      return { updatedAdj, collection };
    });

    await NotificationEventService.onReversalDecision({
      institutionId: institutionId as string,
      adjustmentId: adjustment.id,
      collectionId: result.collection?.id || '',
      receiptNumber: result.collection?.receiptNumber || adjustment.adjustmentNumber,
      amount: Number(adjustment.amount),
      currency: 'EGP',
      status: 'APPROVED',
      reviewedById: reviewerId,
      reviewedByName: req.user?.email || 'Primary Manager',
      studentId: adjustment.studentId,
      requesterId: adjustment.preparedById
    });

    // Re-evaluate student's financial access status (Reversal may restore overdue monthly balance)
    try {
      await MonthlyFeeAccessControlService.evaluateStudentFinancialAccess(
        adjustment.studentId,
        new Date(),
        'REVERSAL_REEVALUATION'
      );
    } catch (evalErr: any) {
      logger.error(`[Accounting] Error evaluating student financial access after reversal: ${evalErr.message}`);
    }

    return res.json({
      message: 'Reversal approved and compensatory financial entries posted',
      adjustment: result.updatedAdj
    });
  } catch (error: any) {
    logger.error(`[Accounting] Error reviewing reversal: ${error.message}`);
    if (error?.statusCode === 409) {
      return res.status(409).json({
        success: false,
        error: error.errorCode || 'CONFLICT',
        message: error.message
      });
    }
    return res.status(500).json({ message: 'Error reviewing reversal', error: error.message });
  }
};

/**
 * POST /api/accounting/collections/:id/approve
 * Phase 2.6.1 (POLICY 03 / POLICY 06 / C-2): Primary Manager reviews and approves a recorded collection,
 * writes an atomic FinancialAuditEvent, and recalculates authoritative student access eligibility.
 */
export const approveCollection = async (req: AuthRequest, res: Response) => {
  try {
    const institutionId = req.user?.institutionId || req.tenantContext?.institutionId;
    const approverId = req.user?.userId;
    const { id } = req.params;
    const { notes } = req.body || {};

    if (!institutionId || !approverId) {
      return res.status(401).json({ message: 'Unauthorized: Missing tenant or user identity' });
    }

    if (!isAuthorizedPrimaryManager(req.user)) {
      return res.status(403).json({
        success: false,
        error: 'PRIMARY_MANAGER_APPROVAL_REQUIRED',
        message: 'Forbidden: Only the canonical Primary Manager may approve collections and authorize student activation.'
      });
    }

    const collection = await db.collection.findFirst({
      where: { id, institutionId: institutionId as string },
      include: { student: { select: { id: true, role: true, financialAccessStatus: true } } }
    });

    if (!collection) {
      return res.status(404).json({ message: 'Collection not found' });
    }

    // Phase 2.6.3A (L-02): Block cross-flow activation bypass on mirrored BRD collections.
    // Mirrored BRD subscription payments MUST be approved exclusively via POST /api/manager/payments/:paymentId/approve.
    if (typeof collection.notes === 'string' && collection.notes.includes('[BRD_PAYMENT:')) {
      return res.status(409).json({
        success: false,
        error: 'BRD_APPROVAL_REQUIRED',
        message: 'Mirrored BRD subscription collections must be approved through the BRD payment approval endpoint.'
      });
    }

    if (collection.status === 'REVERSED') {
      return res.status(409).json({
        success: false,
        error: 'COLLECTION_REVERSED',
        message: 'Cannot approve a reversed collection'
      });
    }

    // Anti-self-approval
    if (collection.cashierUserId === approverId) {
      return res.status(403).json({
        success: false,
        error: 'SELF_APPROVAL_PROHIBITED',
        message: 'Forbidden: Self-approval of collections is strictly prohibited.'
      });
    }

    const approvalResult: any = await db.$transaction(async (tx) => {
      if (typeof (tx as any).$executeRaw === 'function') {
        const lockKey = `collection:approve:${collection.id}`;
        await (tx as any).$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;
      }

      const existingApproval = await tx.financialAuditEvent.findFirst({
        where: {
          institutionId: institutionId as string,
          targetEntity: 'Collection',
          targetEntityId: collection.id,
          eventType: 'COLLECTION_APPROVED'
        }
      });

      if (existingApproval) {
        return { alreadyApproved: true };
      }

      // Phase 2.6.3B-2 (S-02): Transition Collection status to COLLECTED atomically upon Primary Manager approval
      if (collection.status === 'PENDING_APPROVAL' && typeof tx.collection?.update === 'function') {
        await tx.collection.update({
          where: { id: collection.id },
          data: { status: 'COLLECTED' }
        });
      }

      // Phase 2.6.3A (L-03): Credit Cashbox atomically upon Primary Manager approval when Cashbox credit was deferred
      if (collection.cashboxId) {
        const cashTenders = (await (tx.collectionTender as any)?.findMany?.({
          where: { collectionId: collection.id, tenderType: 'CASH' }
        })) || [];
        const totalCash = cashTenders.length > 0
          ? cashTenders.reduce((sum: number, t: any) => sum + Number(t.amount), 0)
          : (collection.paymentMethod === 'CASH' ? Number(collection.amountCollected) : 0);

        if (totalCash > 0) {
          const updatedCashbox = await tx.cashbox.update({
            where: { id: collection.cashboxId },
            data: { currentBalance: { increment: totalCash } }
          });
          await tx.cashboxTransaction.create({
            data: {
              institutionId: institutionId as string,
              branchId: collection.branchId,
              cashboxId: collection.cashboxId,
              type: 'COLLECTION',
              amount: totalCash,
              balanceAfter: updatedCashbox.currentBalance,
              businessDate: new Date().toISOString().slice(0, 10),
              actorUserId: approverId,
              actorRole: 'PRIMARY_MANAGER',
              referenceType: 'COLLECTION',
              referenceId: collection.id,
              notes: `Approved Receipt #${collection.receiptNumber}`,
              status: 'POSTED'
            }
          });
        }
      }

      // Phase 2.6.1 (POLICY 03 / POLICY 06): Allocate unallocated collection amount FIFO to pending obligations
      // atomically upon Primary Manager approval (deferred from Accountant createCollection).
      let remainingToAllocate = Number(collection.unallocatedAmount || 0);
      let totalNewlyAllocated = 0;
      if (remainingToAllocate > 0) {
        const pendingObligations = await tx.studentObligation.findMany({
          where: {
            studentId: collection.studentId,
            institutionId: institutionId as string,
            status: { in: ['PENDING', 'PARTIALLY_PAID', 'OVERDUE'] }
          },
          orderBy: { dueDate: 'asc' }
        });

        for (const obligation of pendingObligations) {
          if (remainingToAllocate <= 0) break;
          const due = Number(obligation.amountDue);
          const collected = Number(obligation.amountCollected);
          const unpaid = due - collected;
          if (unpaid <= 0) continue;

          const allocationForThis = Math.min(remainingToAllocate, unpaid);
          await tx.collectionAllocation.create({
            data: {
              idempotencyKey: `ALLOC_${collection.id}_${obligation.id}`,
              institutionId: institutionId as string,
              branchId: collection.branchId,
              studentId: collection.studentId,
              agreementId: obligation.agreementId,
              collectionId: collection.id,
              obligationId: obligation.id,
              amount: allocationForThis,
              allocatedByUserId: approverId,
              status: 'ACTIVE',
              notes: `Allocated upon Primary Manager approval of receipt #${collection.receiptNumber}`
            }
          });

          const newCollected = collected + allocationForThis;
          const newStatus = newCollected >= due ? 'FULFILLED' : 'PARTIALLY_PAID';
          await tx.studentObligation.update({
            where: { id: obligation.id },
            data: { amountCollected: newCollected, status: newStatus }
          });

          remainingToAllocate -= allocationForThis;
          totalNewlyAllocated += allocationForThis;
        }

        if (totalNewlyAllocated > 0) {
          await tx.collection.update({
            where: { id: collection.id },
            data: {
              allocatedAmount: Number(collection.allocatedAmount || 0) + totalNewlyAllocated,
              unallocatedAmount: Math.max(0, Number(collection.unallocatedAmount || 0) - totalNewlyAllocated)
            }
          });
        }
      }

      const auditEvent = await tx.financialAuditEvent.create({
        data: {
          institutionId: institutionId as string,
          branchId: collection.branchId,
          actorUserId: approverId,
          actorRole: 'PRIMARY_MANAGER',
          targetEntity: 'Collection',
          targetEntityId: collection.id,
          eventType: 'COLLECTION_APPROVED',
          newState: {
            receiptNumber: collection.receiptNumber,
            studentId: collection.studentId,
            amountCollected: Number(collection.amountCollected),
            approvedById: approverId
          },
          metadata: { reason: notes || `Collection #${collection.receiptNumber} approved by Primary Manager` }
        }
      });

      return { alreadyApproved: false, auditEvent };
    });

    if (approvalResult.alreadyApproved) {
      return res.status(409).json({
        success: false,
        error: 'COLLECTION_ALREADY_APPROVED',
        message: 'Collection has already been approved'
      });
    }

    // POLICY 06: Recalculate access eligibility from authoritative overdue obligations
    let accessEvaluation: any = null;
    try {
      accessEvaluation = await MonthlyFeeAccessControlService.evaluateStudentFinancialAccess(
        collection.studentId,
        new Date(),
        'MANAGER_COLLECTION_APPROVAL'
      );
    } catch (evalErr: any) {
      logger.error(`[Accounting] Error recalculating access after collection approval: ${evalErr.message}`);
    }

    return res.json({
      success: true,
      message: 'Collection approved by Primary Manager and access eligibility recalculated',
      collectionId: collection.id,
      auditEventId: approvalResult.auditEvent?.id,
      accessEvaluation
    });
  } catch (error: any) {
    logger.error(`[Accounting] Error approving collection: ${error.message}`);
    return res.status(500).json({ message: 'Error approving collection', error: error.message });
  }
};
