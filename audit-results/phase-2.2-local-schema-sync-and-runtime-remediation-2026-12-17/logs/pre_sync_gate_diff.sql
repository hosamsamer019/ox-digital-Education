-- CreateEnum
CREATE TYPE "CenterHomeworkStatus" AS ENUM ('COMPLETED', 'INCOMPLETE', 'MISSING');

-- AlterTable
ALTER TABLE "Course" ADD COLUMN     "order" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Lesson" ADD COLUMN     "homeworkVideoUrl" TEXT,
ADD COLUMN     "isPublished" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "order" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "prerequisiteAssessmentId" TEXT,
ADD COLUMN     "prerequisitePassingScore" DECIMAL(5,2),
ADD COLUMN     "scheduledPublishAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "CenterHomeworkRecord" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "status" "CenterHomeworkStatus" NOT NULL,
    "notes" TEXT,
    "recordedById" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CenterHomeworkRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfflineCenterExam" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "examDate" TIMESTAMP(3) NOT NULL,
    "maxScore" DECIMAL(6,2) NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OfflineCenterExam_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OfflineCenterExamGrade" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "examId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "obtainedScore" DECIMAL(6,2) NOT NULL,
    "notes" TEXT,
    "recordedById" TEXT NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OfflineCenterExamGrade_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CenterHomeworkRecord_institutionId_lessonId_idx" ON "CenterHomeworkRecord"("institutionId", "lessonId");

-- CreateIndex
CREATE INDEX "CenterHomeworkRecord_institutionId_studentId_idx" ON "CenterHomeworkRecord"("institutionId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "CenterHomeworkRecord_studentId_lessonId_key" ON "CenterHomeworkRecord"("studentId", "lessonId");

-- CreateIndex
CREATE INDEX "OfflineCenterExam_institutionId_teacherId_idx" ON "OfflineCenterExam"("institutionId", "teacherId");

-- CreateIndex
CREATE INDEX "OfflineCenterExam_institutionId_examDate_idx" ON "OfflineCenterExam"("institutionId", "examDate");

-- CreateIndex
CREATE INDEX "OfflineCenterExamGrade_institutionId_studentId_idx" ON "OfflineCenterExamGrade"("institutionId", "studentId");

-- CreateIndex
CREATE INDEX "OfflineCenterExamGrade_institutionId_examId_idx" ON "OfflineCenterExamGrade"("institutionId", "examId");

-- CreateIndex
CREATE UNIQUE INDEX "OfflineCenterExamGrade_examId_studentId_key" ON "OfflineCenterExamGrade"("examId", "studentId");

-- CreateIndex
CREATE INDEX "Course_institutionId_order_idx" ON "Course"("institutionId", "order");

-- CreateIndex
CREATE INDEX "Lesson_courseId_order_idx" ON "Lesson"("courseId", "order");

-- AddForeignKey
ALTER TABLE "CenterHomeworkRecord" ADD CONSTRAINT "CenterHomeworkRecord_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CenterHomeworkRecord" ADD CONSTRAINT "CenterHomeworkRecord_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfflineCenterExamGrade" ADD CONSTRAINT "OfflineCenterExamGrade_examId_fkey" FOREIGN KEY ("examId") REFERENCES "OfflineCenterExam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OfflineCenterExamGrade" ADD CONSTRAINT "OfflineCenterExamGrade_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

