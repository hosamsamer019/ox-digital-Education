import { tenantContextMiddleware } from '@shared/utils';
import { Router } from 'express';
import { verifyToken, checkRole } from '../middlewares/auth.middleware.js';
import { 
  getAdminAnalytics, 
  getParentAnalytics,
  getParentChildOverview,
  getTeacherAnalytics,
  getStudentOverview,
  getStudentCharts,
  getStudentRecent,
  getStudentReport,
  getRiskAnalytics,
  getAIStats,
  getAcademicAssessmentController
} from '../controllers/analytics.controller.js';
import { stripeWebhook } from '../controllers/stripe.webhook.js';
import express from 'express';

const router = Router();

// Stripe webhook — raw body is preserved in src/index.ts before express.json()
router.post('/stripe/webhook', stripeWebhook);

// Enforce authoritative authentication and server-side tenant isolation across all operational analytics routes
router.use(verifyToken);
router.use(tenantContextMiddleware({ requireTenant: true }));

router.get('/admin', checkRole(['admin']), getAdminAnalytics);
router.get('/risk', checkRole(['admin', 'teacher']), getRiskAnalytics);
router.get('/ai-stats', checkRole(['admin', 'teacher']), getAIStats);
router.get('/parent', getParentAnalytics);
router.get('/parent/child/:id/overview', getParentChildOverview);
router.get('/teacher/:id/overview', getTeacherAnalytics);

router.get('/student/overview', getStudentOverview);
router.get('/student/charts', getStudentCharts);
router.get('/student/recent', getStudentRecent);
router.get('/academic', getAcademicAssessmentController);
router.get('/academic/:studentId', getAcademicAssessmentController);
router.get('/report/:studentId', getStudentReport);

export default router;
