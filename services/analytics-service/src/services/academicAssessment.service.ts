import { db } from '../../../../packages/database/src/index.js';
import {
  AcademicAssessmentResult,
  CalculationOptions,
  calculateAcademicAssessment
} from './academicAssessment.calculator.js';

export * from './academicAssessment.calculator.js';

/**
 * Fetches and evaluates academic assessment for a specific student from the database.
 */
export async function getStudentAcademicAssessment(
  studentId: string,
  options?: CalculationOptions & { institutionId?: string | null }
): Promise<AcademicAssessmentResult> {
  if (!studentId) {
    return calculateAcademicAssessment([], options);
  }

  const instId = options?.institutionId && options.institutionId.trim() ? options.institutionId.trim() : null;

  // 1. Fetch ExamAttempts (scoped to institution when provided)
  const examAttempts = await db.examAttempt.findMany({
    where: {
      studentId,
      ...(instId ? { exam: { course: { institutionId: instId } } } : {})
    },
    include: { exam: { select: { id: true, title: true, totalPoints: true, courseId: true } } },
    orderBy: { createdAt: 'desc' }
  });

  // 2. Fetch AssessmentAttempts (scoped to institution when provided)
  const assessmentAttempts = await db.assessmentAttempt.findMany({
    where: {
      studentId,
      ...(instId ? { assessment: { course: { institutionId: instId } } } : {})
    },
    include: { assessment: { select: { id: true, title: true, totalPoints: true, courseId: true } } },
    orderBy: { createdAt: 'desc' }
  });

  const combinedAttempts = [...examAttempts, ...assessmentAttempts];

  return calculateAcademicAssessment(combinedAttempts, options);
}
