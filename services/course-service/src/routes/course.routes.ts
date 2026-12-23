import { tenantContextMiddleware } from '@shared/utils';
import { Router } from 'express';
import {
  getCourses,
  getAvailableCourses,
  enrollCourse,
  getCourseDetails,
  getStudentCourseStats,
  createCourse,
  updateCourse,
  createLesson,
  updateLesson,
  getLessons,
  getLessonDetails,
  deleteCourse,
  restoreCourse,
  deleteLesson,
  updateVideoProgress,
  getVideoAnalytics,
  submitLessonQuiz,
  getUploads,
  postLessonEvents,
  confirmTeacherCompletion,
  getStudentVideoAnalytics,
  generateLessonVideoTicket,
  streamLessonVideo,
  streamLessonHls
} from '../controllers/course.controller.js';
import {
  reorderCourses,
  reorderLessons,
  getCategorizedVideoLibrary,
  toggleLessonPublish,
  previewLessonVideo,
  recordCenterHomework,
  listCenterHomework,
  createOfflineExam,
  listOfflineExams,
  updateOfflineExam,
  recordOfflineExamGrades,
  getStudentOfflineRecords,
} from '../controllers/brdEducation.controller.js';
import { verifyToken, checkRole } from '../middlewares/auth.middleware.js';

const router = Router();

// Enforce server-side tenant isolation across all course routes
router.use(verifyToken, tenantContextMiddleware());

router.get('/', verifyToken, getCourses);
router.get('/available', verifyToken, getAvailableCourses);
router.get('/student/stats', verifyToken, getStudentCourseStats);

// BRD FR-01..FR-09 Routes (must be mounted before /:id catch-all)
router.put('/reorder', verifyToken, checkRole(['teacher', 'admin']), reorderCourses);
router.put('/:courseId/lessons/reorder', verifyToken, checkRole(['teacher', 'admin']), reorderLessons);
router.get('/video-library', verifyToken, checkRole(['teacher', 'admin']), getCategorizedVideoLibrary);
router.patch('/lessons/:id/publish-toggle', verifyToken, checkRole(['teacher', 'admin']), toggleLessonPublish);
router.get('/lessons/:id/preview', verifyToken, checkRole(['teacher', 'admin']), previewLessonVideo);
router.post('/center-homework', verifyToken, checkRole(['teacher', 'admin']), recordCenterHomework);
router.post('/center-homework/bulk', verifyToken, checkRole(['teacher', 'admin']), recordCenterHomework);
router.get('/center-homework', verifyToken, listCenterHomework);
router.get('/offline-exams', verifyToken, checkRole(['teacher', 'admin']), listOfflineExams);
router.post('/offline-exams', verifyToken, checkRole(['teacher', 'admin']), createOfflineExam);
router.put('/offline-exams/:examId', verifyToken, checkRole(['teacher', 'admin']), updateOfflineExam);
router.post('/offline-exams/:examId/grades', verifyToken, checkRole(['teacher', 'admin']), recordOfflineExamGrades);
router.post('/offline-exams/:examId/grades/bulk', verifyToken, checkRole(['teacher', 'admin']), recordOfflineExamGrades);
router.get('/offline-exams/student/:studentId', verifyToken, getStudentOfflineRecords);

router.post('/:id/enroll', verifyToken, enrollCourse);
router.get('/lessons', verifyToken, getLessons);
router.get('/lessons/:id', verifyToken, getLessonDetails);
router.get('/lessons/:id/video-ticket', verifyToken, generateLessonVideoTicket);
router.head('/lessons/:id/stream', verifyToken, streamLessonVideo);
router.get('/lessons/:id/stream', verifyToken, streamLessonVideo);
router.get('/lessons/:id/hls', verifyToken, streamLessonHls);
router.get('/lessons/:id/hls/*', verifyToken, streamLessonHls);
// NF-02: Mount /uploads before /:id catch-all so it is never shadowed
router.get('/uploads', verifyToken, checkRole(['teacher', 'admin']), getUploads);
router.get('/:id', verifyToken, getCourseDetails);
router.post('/lessons/:id/quiz/:quizId/submit', verifyToken, submitLessonQuiz);

// Course Management (restricted to teachers and admins)
router.post('/', verifyToken, checkRole(['teacher', 'admin']), createCourse);
router.put('/:id', verifyToken, checkRole(['teacher', 'admin']), updateCourse);
router.post('/lessons', verifyToken, checkRole(['teacher', 'admin']), createLesson);
router.put('/lessons/:id', verifyToken, checkRole(['teacher', 'admin']), updateLesson);

router.delete('/:id', verifyToken, checkRole(['teacher', 'admin']), deleteCourse);
router.post('/:id/restore', verifyToken, checkRole(['teacher', 'admin']), restoreCourse);
router.delete('/lessons/:id', verifyToken, checkRole(['teacher', 'admin']), deleteLesson);

// Video Progress Routes
router.post('/lessons/:id/progress', verifyToken, updateVideoProgress);
router.post('/lessons/:id/events', verifyToken, postLessonEvents);
router.post('/lessons/:id/teacher-complete', verifyToken, checkRole(['teacher', 'admin']), confirmTeacherCompletion);
router.get('/lessons/:id/analytics', verifyToken, checkRole(['teacher', 'admin']), getVideoAnalytics);
router.get('/students/:studentId/analytics/video', verifyToken, checkRole(['teacher', 'admin']), getStudentVideoAnalytics);

export default router;
