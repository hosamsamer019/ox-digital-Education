import { Router } from 'express';
import {
  getAllExams,
  getExamsByCourse,
  getExamDetails,
  createExam,
  updateExam,
  deleteExam,
  startAttempt,
  submitAttempt,
  syncAttempt,
  reportViolation
} from '../controllers/exam.controller.js';
import { tenantContextMiddleware } from '@shared/utils';
import { verifyToken, checkRole } from '../middlewares/auth.middleware.js';

const router = Router();

// All exam routes require authentication and authoritative tenant isolation
router.use(verifyToken);
router.use(tenantContextMiddleware({ requireTenant: true }));

router.get('/', getAllExams);
router.post('/', checkRole(['teacher', 'admin']), createExam);
router.get('/course/:courseId', getExamsByCourse);
router.get('/:id', getExamDetails);
router.put('/:id', checkRole(['teacher', 'admin']), updateExam);
router.delete('/:id', checkRole(['teacher', 'admin']), deleteExam);
router.post('/:id/start', startAttempt);
router.post('/:id/submit', submitAttempt);
router.post('/:id/sync', syncAttempt);
router.post('/:id/violation', reportViolation);

export default router;
