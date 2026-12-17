import { Router, NextFunction, Response } from 'express';
import { tenantContextMiddleware } from '@shared/utils';
import { verifyToken, checkRole, AuthRequest } from '../middlewares/auth.middleware.js';
import { imageUploadMiddleware } from '../middlewares/upload.middleware.js';
import * as assessmentController from '../controllers/assessment.controller.js';

const router = Router();
const requireTenant = tenantContextMiddleware({ requireTenant: true });

// Phase 1.8 (SEC-02): Enforce tenantContextMiddleware on ALL registered users while preserving
// explicitly scoped external-student/guest exam sessions on attempt routes.
const requireTenantForRegisteredUsers = (req: AuthRequest, res: Response, next: NextFunction) => {
  const role = (req.user?.role || '').toUpperCase();
  if (req.user?.isGuest || req.user?.isExternalStudent || role === 'EXTERNAL_STUDENT') {
    return next();
  }
  return requireTenant(req as any, res as any, next);
};

// Asset endpoints (General / Draft / Admin)
router.post('/assets/upload', verifyToken, requireTenant, checkRole(['TEACHER', 'ADMIN']), imageUploadMiddleware.single('image'), assessmentController.uploadQuestionAsset);
router.delete('/assets/:assetId', verifyToken, requireTenant, checkRole(['TEACHER', 'ADMIN']), assessmentController.deleteQuestionAsset);
router.post('/admin/cleanup-assets', verifyToken, requireTenant, checkRole(['ADMIN']), assessmentController.cleanupAssessmentAssets);

// Teacher and Admin management endpoints
router.get('/teacher/results/:id', verifyToken, requireTenant, checkRole(['TEACHER', 'ADMIN']), assessmentController.getAssessmentResults);
router.get('/teacher/external-results/:id', verifyToken, requireTenant, checkRole(['TEACHER', 'ADMIN']), assessmentController.getExternalResults);
router.get('/admin/external-attempts', verifyToken, requireTenant, checkRole(['ADMIN']), assessmentController.getAllExternalAttempts);
router.get('/teacher/students/:studentId', verifyToken, requireTenant, checkRole(['TEACHER', 'ADMIN']), assessmentController.getStudentAssessments);
router.post('/', verifyToken, requireTenant, checkRole(['TEACHER', 'ADMIN']), assessmentController.createAssessment);

// Parent endpoints
router.get('/parent/children/:studentId', verifyToken, requireTenant, checkRole(['PARENT']), assessmentController.getParentChildAssessments);

// Student / Generic endpoints
router.get('/', verifyToken, requireTenant, assessmentController.getAllAssessments);
router.get('/:id', verifyToken, requireTenantForRegisteredUsers, assessmentController.enforceAssessmentTeacherFinancialAccess, assessmentController.getAssessment);
router.put('/:id', verifyToken, requireTenant, checkRole(['TEACHER', 'ADMIN']), assessmentController.updateAssessment);
router.delete('/:id', verifyToken, requireTenant, checkRole(['TEACHER', 'ADMIN']), assessmentController.deleteAssessment);
router.post('/:id/start', verifyToken, requireTenantForRegisteredUsers, assessmentController.enforceAssessmentTeacherFinancialAccess, assessmentController.startAssessment);
router.put('/:id/attempt/answers', verifyToken, requireTenantForRegisteredUsers, assessmentController.enforceAssessmentTeacherFinancialAccess, assessmentController.saveAnswers);
router.post('/:id/attempt/submit', verifyToken, requireTenantForRegisteredUsers, assessmentController.enforceAssessmentTeacherFinancialAccess, assessmentController.submitAssessment);
router.post('/:id/attempt/violation', verifyToken, requireTenantForRegisteredUsers, assessmentController.enforceAssessmentTeacherFinancialAccess, assessmentController.reportAssessmentViolation);
router.get('/:id/attempts/:attemptId/review', verifyToken, requireTenantForRegisteredUsers, assessmentController.enforceAssessmentTeacherFinancialAccess, assessmentController.getAssessmentReview);

// Per-assessment asset endpoints
router.post('/:id/assets/upload', verifyToken, requireTenant, checkRole(['TEACHER', 'ADMIN']), imageUploadMiddleware.single('image'), assessmentController.uploadQuestionAsset);
router.get('/:id/assets', verifyToken, requireTenantForRegisteredUsers, assessmentController.enforceAssessmentTeacherFinancialAccess, assessmentController.getAssessmentAssets);
router.delete('/:id/assets/:assetId', verifyToken, requireTenant, checkRole(['TEACHER', 'ADMIN']), assessmentController.deleteQuestionAsset);

export default router;

