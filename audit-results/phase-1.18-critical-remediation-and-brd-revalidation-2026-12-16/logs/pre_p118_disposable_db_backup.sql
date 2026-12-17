--
-- PostgreSQL database dump
--

\restrict hlfbh8d0ClsdYzzDc2Vw70VowC7gXW8e7rxmf2rL4YqWgfMKIbCgdpZA9tLNFvZ

-- Dumped from database version 15.19
-- Dumped by pg_dump version 15.19

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: AcademicLevel; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."AcademicLevel" AS ENUM (
    'PREP_1',
    'PREP_2',
    'PREP_3',
    'SEC_1',
    'SEC_2',
    'SEC_3'
);


ALTER TYPE public."AcademicLevel" OWNER TO ox_p112_user;

--
-- Name: AdjustmentStatus; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."AdjustmentStatus" AS ENUM (
    'DRAFT',
    'PENDING_APPROVAL',
    'APPROVED',
    'REJECTED',
    'APPLIED',
    'REVERSED'
);


ALTER TYPE public."AdjustmentStatus" OWNER TO ox_p112_user;

--
-- Name: AdjustmentType; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."AdjustmentType" AS ENUM (
    'CREDIT_NOTE',
    'DEBIT_NOTE',
    'FEE_WAIVER',
    'REFUND_REQUEST',
    'DISPUTE_ADJUSTMENT'
);


ALTER TYPE public."AdjustmentType" OWNER TO ox_p112_user;

--
-- Name: AgreementStatus; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."AgreementStatus" AS ENUM (
    'DRAFT',
    'ACTIVE',
    'COMPLETED',
    'TERMINATED',
    'TRANSFERRED'
);


ALTER TYPE public."AgreementStatus" OWNER TO ox_p112_user;

--
-- Name: AllocationStatus; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."AllocationStatus" AS ENUM (
    'ACTIVE',
    'REVERSED'
);


ALTER TYPE public."AllocationStatus" OWNER TO ox_p112_user;

--
-- Name: AssessmentType; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."AssessmentType" AS ENUM (
    'ASSIGNMENT',
    'QUIZ',
    'EXAM'
);


ALTER TYPE public."AssessmentType" OWNER TO ox_p112_user;

--
-- Name: AttemptStatus; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."AttemptStatus" AS ENUM (
    'STARTED',
    'IN_PROGRESS',
    'SUBMITTED',
    'TIME_EXPIRED',
    'GRADED',
    'CHEATING'
);


ALTER TYPE public."AttemptStatus" OWNER TO ox_p112_user;

--
-- Name: BranchStatus; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."BranchStatus" AS ENUM (
    'ACTIVE',
    'INACTIVE',
    'ARCHIVED'
);


ALTER TYPE public."BranchStatus" OWNER TO ox_p112_user;

--
-- Name: CashMovementType; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."CashMovementType" AS ENUM (
    'COLLECTION',
    'EXPENSE',
    'TRANSFER_IN',
    'TRANSFER_OUT',
    'COLLECTION_REVERSED',
    'EXPENSE_REVERSED',
    'TRANSFER_REVERSED'
);


ALTER TYPE public."CashMovementType" OWNER TO ox_p112_user;

--
-- Name: CashboxStatus; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."CashboxStatus" AS ENUM (
    'ACTIVE',
    'INACTIVE',
    'SUSPENDED'
);


ALTER TYPE public."CashboxStatus" OWNER TO ox_p112_user;

--
-- Name: CollectionStatus; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."CollectionStatus" AS ENUM (
    'COLLECTED',
    'DEPOSITED',
    'REVERSED'
);


ALTER TYPE public."CollectionStatus" OWNER TO ox_p112_user;

--
-- Name: CountryCode; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."CountryCode" AS ENUM (
    'EG'
);


ALTER TYPE public."CountryCode" OWNER TO ox_p112_user;

--
-- Name: EducationLevel; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."EducationLevel" AS ENUM (
    'PRIMARY',
    'PREPARATORY',
    'SECONDARY',
    'UNIVERSITY',
    'OTHER'
);


ALTER TYPE public."EducationLevel" OWNER TO ox_p112_user;

--
-- Name: EvidenceStatus; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."EvidenceStatus" AS ENUM (
    'PENDING',
    'CERTIFIED',
    'REJECTED',
    'REVOKED'
);


ALTER TYPE public."EvidenceStatus" OWNER TO ox_p112_user;

--
-- Name: FinancialAccessStatus; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."FinancialAccessStatus" AS ENUM (
    'ACTIVE',
    'GRACE_PERIOD',
    'LOCKED',
    'RESTRICTED'
);


ALTER TYPE public."FinancialAccessStatus" OWNER TO ox_p112_user;

--
-- Name: FinancialAccountStatus; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."FinancialAccountStatus" AS ENUM (
    'ACTIVE',
    'SUSPENDED',
    'CLOSED'
);


ALTER TYPE public."FinancialAccountStatus" OWNER TO ox_p112_user;

--
-- Name: GradeLevel; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."GradeLevel" AS ENUM (
    'PRIMARY_1',
    'PRIMARY_2',
    'PRIMARY_3',
    'PRIMARY_4',
    'PRIMARY_5',
    'PRIMARY_6',
    'PREPARATORY_1',
    'PREPARATORY_2',
    'PREPARATORY_3',
    'SECONDARY_1',
    'SECONDARY_2',
    'SECONDARY_3',
    'OTHER'
);


ALTER TYPE public."GradeLevel" OWNER TO ox_p112_user;

--
-- Name: InstitutionStatus; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."InstitutionStatus" AS ENUM (
    'ACTIVE',
    'SUSPENDED',
    'ARCHIVED'
);


ALTER TYPE public."InstitutionStatus" OWNER TO ox_p112_user;

--
-- Name: InvitationStatus; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."InvitationStatus" AS ENUM (
    'PENDING',
    'ACCEPTED',
    'REVOKED',
    'EXPIRED'
);


ALTER TYPE public."InvitationStatus" OWNER TO ox_p112_user;

--
-- Name: MediaSourceType; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."MediaSourceType" AS ENUM (
    'GOOGLE_DRIVE',
    'YOUTUBE',
    'DIRECT'
);


ALTER TYPE public."MediaSourceType" OWNER TO ox_p112_user;

--
-- Name: MovementStatus; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."MovementStatus" AS ENUM (
    'POSTED',
    'REVERSED'
);


ALTER TYPE public."MovementStatus" OWNER TO ox_p112_user;

--
-- Name: ObligationStatus; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."ObligationStatus" AS ENUM (
    'PENDING',
    'PARTIALLY_PAID',
    'FULFILLED',
    'OVERDUE',
    'WAIVED'
);


ALTER TYPE public."ObligationStatus" OWNER TO ox_p112_user;

--
-- Name: ObligationType; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."ObligationType" AS ENUM (
    'MONTHLY_FEE',
    'SEMESTER_FEE',
    'TERM_FEE',
    'FULL_PERIOD_FEE',
    'ACTIVITY_FEE',
    'OTHER'
);


ALTER TYPE public."ObligationType" OWNER TO ox_p112_user;

--
-- Name: PaymentMethod; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."PaymentMethod" AS ENUM (
    'CASH',
    'POS_CARD',
    'BANK_TRANSFER',
    'CHEQUE',
    'OTHER'
);


ALTER TYPE public."PaymentMethod" OWNER TO ox_p112_user;

--
-- Name: PaymentStatus; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."PaymentStatus" AS ENUM (
    'PENDING',
    'PROCESSING',
    'COMPLETED',
    'FAILED',
    'REFUNDED'
);


ALTER TYPE public."PaymentStatus" OWNER TO ox_p112_user;

--
-- Name: PolicyMode; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."PolicyMode" AS ENUM (
    'GLOBAL',
    'PER_BRANCH'
);


ALTER TYPE public."PolicyMode" OWNER TO ox_p112_user;

--
-- Name: ProcessedMediaStatus; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."ProcessedMediaStatus" AS ENUM (
    'PENDING',
    'DOWNLOADING',
    'TRANSCODING',
    'COMPLETED',
    'FAILED',
    'SUPERSEDED',
    'PURGING'
);


ALTER TYPE public."ProcessedMediaStatus" OWNER TO ox_p112_user;

--
-- Name: RecognitionStatus; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."RecognitionStatus" AS ENUM (
    'POSTED',
    'REVERSED'
);


ALTER TYPE public."RecognitionStatus" OWNER TO ox_p112_user;

--
-- Name: ReconciliationStatus; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."ReconciliationStatus" AS ENUM (
    'BALANCED',
    'DISCREPANCY_PENDING_INVESTIGATION',
    'DISCREPANCY_RESOLVED'
);


ALTER TYPE public."ReconciliationStatus" OWNER TO ox_p112_user;

--
-- Name: RestrictionAction; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."RestrictionAction" AS ENUM (
    'RESTRICTED',
    'REACTIVATED'
);


ALTER TYPE public."RestrictionAction" OWNER TO ox_p112_user;

--
-- Name: Role; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."Role" AS ENUM (
    'ADMIN',
    'PRIMARY_MANAGER',
    'ACCOUNTANT',
    'TEACHER',
    'ONLINE_STUDENT',
    'CENTER_STUDENT',
    'PARENT'
);


ALTER TYPE public."Role" OWNER TO ox_p112_user;

--
-- Name: UploadStatus; Type: TYPE; Schema: public; Owner: ox_p112_user
--

CREATE TYPE public."UploadStatus" AS ENUM (
    'PENDING',
    'UPLOADING',
    'UPLOAD_COMPLETED',
    'PROCESSING',
    'TRANSCODING',
    'COMPLETED',
    'FAILED'
);


ALTER TYPE public."UploadStatus" OWNER TO ox_p112_user;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: Assessment; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."Assessment" (
    id text NOT NULL,
    title text NOT NULL,
    description text,
    type public."AssessmentType" NOT NULL,
    "courseId" text NOT NULL,
    "lessonId" text,
    "teacherId" text NOT NULL,
    "openAt" timestamp(3) without time zone,
    "closeAt" timestamp(3) without time zone,
    "durationMinutes" integer,
    status text DEFAULT 'PUBLISHED'::text NOT NULL,
    "totalPoints" double precision DEFAULT 100 NOT NULL,
    questions jsonb,
    "passingScore" double precision,
    "showResult" boolean DEFAULT true NOT NULL,
    randomization boolean DEFAULT false NOT NULL,
    "requiresCamera" boolean DEFAULT false NOT NULL,
    "allowExternalStudents" boolean DEFAULT false NOT NULL,
    "examAccessCode" text,
    "allowedIps" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."Assessment" OWNER TO ox_p112_user;

--
-- Name: AssessmentAttempt; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."AssessmentAttempt" (
    id text NOT NULL,
    "assessmentId" text NOT NULL,
    "studentId" text NOT NULL,
    status public."AttemptStatus" NOT NULL,
    "startedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "expiresAt" timestamp(3) without time zone,
    "submittedAt" timestamp(3) without time zone,
    score double precision,
    "totalPoints" double precision,
    percentage double precision,
    answers jsonb,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    "violationCount" integer DEFAULT 0 NOT NULL,
    "cheatingDetected" boolean DEFAULT false NOT NULL,
    "cheatingReason" text,
    "cheatingDetectedAt" timestamp(3) without time zone,
    violations jsonb,
    "ipAddress" text,
    "userAgent" text
);


ALTER TABLE public."AssessmentAttempt" OWNER TO ox_p112_user;

--
-- Name: Attendance; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."Attendance" (
    id text NOT NULL,
    "studentId" text NOT NULL,
    date timestamp(3) without time zone NOT NULL,
    status text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public."Attendance" OWNER TO ox_p112_user;

--
-- Name: BankAccount; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."BankAccount" (
    id text NOT NULL,
    "institutionId" text NOT NULL,
    "branchId" text,
    "bankName" text NOT NULL,
    "accountNumber" text NOT NULL,
    "accountHolder" text,
    iban text,
    currency text DEFAULT 'EGP'::text NOT NULL,
    "currentBalance" numeric(12,2) DEFAULT 0 NOT NULL,
    status text DEFAULT 'ACTIVE'::text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."BankAccount" OWNER TO ox_p112_user;

--
-- Name: BankTransaction; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."BankTransaction" (
    id text NOT NULL,
    "institutionId" text NOT NULL,
    "bankAccountId" text NOT NULL,
    "referenceNumber" text NOT NULL,
    "transactionDate" timestamp(3) without time zone NOT NULL,
    amount numeric(12,2) NOT NULL,
    direction text DEFAULT 'CREDIT'::text NOT NULL,
    status text DEFAULT 'UNMATCHED'::text NOT NULL,
    "matchedCollectionId" text,
    "matchedExpenseId" text,
    "rawDescription" text,
    "matchedAt" timestamp(3) without time zone,
    "matchedByUserId" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public."BankTransaction" OWNER TO ox_p112_user;

--
-- Name: Branch; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."Branch" (
    id text NOT NULL,
    "institutionId" text NOT NULL,
    name text NOT NULL,
    code text NOT NULL,
    "isOnline" boolean DEFAULT false NOT NULL,
    "isDefault" boolean DEFAULT false NOT NULL,
    status public."BranchStatus" DEFAULT 'ACTIVE'::public."BranchStatus" NOT NULL,
    address text,
    phone text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    "deletedAt" timestamp(3) without time zone
);


ALTER TABLE public."Branch" OWNER TO ox_p112_user;

--
-- Name: BranchReceiptCounter; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."BranchReceiptCounter" (
    "branchId" text NOT NULL,
    "lastSequence" integer DEFAULT 0 NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."BranchReceiptCounter" OWNER TO ox_p112_user;

--
-- Name: BranchSequentialReceipt; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."BranchSequentialReceipt" (
    id text NOT NULL,
    "branchId" text NOT NULL,
    "receiptNumber" text NOT NULL,
    "sequenceNumber" integer NOT NULL,
    "paymentId" text NOT NULL,
    "studentId" text NOT NULL,
    "teacherId" text NOT NULL,
    "accountantId" text NOT NULL,
    amount double precision NOT NULL,
    "receivingMethod" text NOT NULL,
    "monthsCovered" text NOT NULL,
    "pdfPath" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public."BranchSequentialReceipt" OWNER TO ox_p112_user;

--
-- Name: Cashbox; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."Cashbox" (
    id text NOT NULL,
    "institutionId" text NOT NULL,
    "branchId" text NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    status public."CashboxStatus" DEFAULT 'ACTIVE'::public."CashboxStatus" NOT NULL,
    currency text DEFAULT 'EGP'::text NOT NULL,
    "currentBalance" numeric(12,2) DEFAULT 0 NOT NULL,
    "assignedCashierId" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    "deletedAt" timestamp(3) without time zone
);


ALTER TABLE public."Cashbox" OWNER TO ox_p112_user;

--
-- Name: CashboxReconciliation; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."CashboxReconciliation" (
    id text NOT NULL,
    "institutionId" text NOT NULL,
    "branchId" text NOT NULL,
    "cashboxId" text NOT NULL,
    "businessDate" text NOT NULL,
    "reconciledAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "reconciledByUserId" text NOT NULL,
    "openingBalance" numeric(12,2) NOT NULL,
    "totalCollections" numeric(12,2) NOT NULL,
    "totalIncomingTransfers" numeric(12,2) NOT NULL,
    "totalOutgoingTransfers" numeric(12,2) NOT NULL,
    "totalExpenses" numeric(12,2) NOT NULL,
    "expectedClosingBalance" numeric(12,2) NOT NULL,
    "actualCountedClosingBalance" numeric(12,2) NOT NULL,
    difference numeric(12,2) NOT NULL,
    status public."ReconciliationStatus" DEFAULT 'BALANCED'::public."ReconciliationStatus" NOT NULL,
    notes text
);


ALTER TABLE public."CashboxReconciliation" OWNER TO ox_p112_user;

--
-- Name: CashboxTransaction; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."CashboxTransaction" (
    id text NOT NULL,
    "institutionId" text NOT NULL,
    "branchId" text NOT NULL,
    "cashboxId" text NOT NULL,
    type public."CashMovementType" NOT NULL,
    amount numeric(12,2) NOT NULL,
    "balanceAfter" numeric(12,2) NOT NULL,
    "businessDate" text NOT NULL,
    "timestamp" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "actorUserId" text NOT NULL,
    "actorRole" public."Role" NOT NULL,
    "referenceId" text,
    "referenceType" text,
    "counterpartCashboxId" text,
    "counterpartTransactionId" text,
    notes text,
    status public."MovementStatus" DEFAULT 'POSTED'::public."MovementStatus" NOT NULL,
    "reversedAt" timestamp(3) without time zone,
    "reversedBy" text,
    "reversalReason" text
);


ALTER TABLE public."CashboxTransaction" OWNER TO ox_p112_user;

--
-- Name: CenterGroup; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."CenterGroup" (
    id text NOT NULL,
    "institutionId" text,
    "branchId" text,
    "deletedAt" timestamp(3) without time zone,
    name text NOT NULL,
    schedule text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."CenterGroup" OWNER TO ox_p112_user;

--
-- Name: ChatMessage; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."ChatMessage" (
    id text NOT NULL,
    "sessionId" text NOT NULL,
    role text NOT NULL,
    content text NOT NULL,
    tokens integer,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public."ChatMessage" OWNER TO ox_p112_user;

--
-- Name: ChatSession; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."ChatSession" (
    id text NOT NULL,
    "userId" text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."ChatSession" OWNER TO ox_p112_user;

--
-- Name: Collection; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."Collection" (
    id text NOT NULL,
    "institutionId" text NOT NULL,
    "branchId" text NOT NULL,
    "cashboxId" text,
    "cashierUserId" text NOT NULL,
    "studentId" text NOT NULL,
    "obligationId" text,
    "receiptNumber" text NOT NULL,
    "amountCollected" numeric(12,2) NOT NULL,
    "allocatedAmount" numeric(12,2) DEFAULT 0 NOT NULL,
    "unallocatedAmount" numeric(12,2) NOT NULL,
    "paymentMethod" public."PaymentMethod" DEFAULT 'CASH'::public."PaymentMethod" NOT NULL,
    status public."CollectionStatus" DEFAULT 'COLLECTED'::public."CollectionStatus" NOT NULL,
    "collectedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    notes text,
    "reversedAt" timestamp(3) without time zone,
    "reversedByUserId" text,
    "reversalReason" text,
    "payerUserId" text,
    "payerName" text,
    "payerPhone" text,
    "receiptPdfUrl" text
);


ALTER TABLE public."Collection" OWNER TO ox_p112_user;

--
-- Name: CollectionAllocation; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."CollectionAllocation" (
    id text NOT NULL,
    "idempotencyKey" text NOT NULL,
    "institutionId" text NOT NULL,
    "branchId" text NOT NULL,
    "studentId" text NOT NULL,
    "agreementId" text NOT NULL,
    "collectionId" text NOT NULL,
    "obligationId" text NOT NULL,
    amount numeric(12,2) NOT NULL,
    "allocatedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "allocatedByUserId" text NOT NULL,
    status public."AllocationStatus" DEFAULT 'ACTIVE'::public."AllocationStatus" NOT NULL,
    notes text,
    "reversedAt" timestamp(3) without time zone,
    "reversedByUserId" text,
    "reversalReason" text
);


ALTER TABLE public."CollectionAllocation" OWNER TO ox_p112_user;

--
-- Name: CollectionTender; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."CollectionTender" (
    id text NOT NULL,
    "collectionId" text NOT NULL,
    "tenderType" public."PaymentMethod" NOT NULL,
    amount numeric(12,2) NOT NULL,
    "cashboxId" text,
    "posTerminalId" text,
    "posAuthCode" text,
    "cardLastFour" text,
    "bankReferenceNumber" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public."CollectionTender" OWNER TO ox_p112_user;

--
-- Name: Course; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."Course" (
    id text NOT NULL,
    "institutionId" text,
    "branchId" text,
    "deletedAt" timestamp(3) without time zone,
    title text NOT NULL,
    description text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "teacherId" text NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    category text,
    price double precision DEFAULT 0 NOT NULL,
    status text DEFAULT 'PUBLISHED'::text NOT NULL,
    "academicLevel" public."AcademicLevel",
    country public."CountryCode",
    "educationLevel" public."EducationLevel",
    "gradeLevel" public."GradeLevel"
);


ALTER TABLE public."Course" OWNER TO ox_p112_user;

--
-- Name: CourseEnrollment; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."CourseEnrollment" (
    id text NOT NULL,
    "studentId" text NOT NULL,
    "courseId" text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public."CourseEnrollment" OWNER TO ox_p112_user;

--
-- Name: DailyPlatformStats; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."DailyPlatformStats" (
    id text NOT NULL,
    date timestamp(3) without time zone NOT NULL,
    "usersCount" integer DEFAULT 0 NOT NULL,
    "activeUsers" integer DEFAULT 0 NOT NULL,
    "videosWatched" integer DEFAULT 0 NOT NULL,
    "examsCompleted" integer DEFAULT 0 NOT NULL,
    revenue double precision DEFAULT 0 NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."DailyPlatformStats" OWNER TO ox_p112_user;

--
-- Name: Exam; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."Exam" (
    id text NOT NULL,
    title text NOT NULL,
    "courseId" text NOT NULL,
    duration integer DEFAULT 60 NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    questions jsonb,
    "requiresCamera" boolean DEFAULT false NOT NULL,
    "endTime" timestamp(3) without time zone,
    "passingScore" double precision DEFAULT 50 NOT NULL,
    randomization boolean DEFAULT false NOT NULL,
    "startTime" timestamp(3) without time zone,
    "instantGrading" boolean DEFAULT true NOT NULL,
    "showResult" boolean DEFAULT true NOT NULL,
    "totalPoints" double precision
);


ALTER TABLE public."Exam" OWNER TO ox_p112_user;

--
-- Name: ExamAttempt; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."ExamAttempt" (
    id text NOT NULL,
    "examId" text NOT NULL,
    score double precision NOT NULL,
    status public."AttemptStatus" DEFAULT 'STARTED'::public."AttemptStatus" NOT NULL,
    "submittedAt" timestamp(3) without time zone,
    "isGraded" boolean DEFAULT false NOT NULL,
    "totalPoints" double precision,
    percentage double precision,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "studentId" text NOT NULL,
    answers jsonb
);


ALTER TABLE public."ExamAttempt" OWNER TO ox_p112_user;

--
-- Name: ExamViolation; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."ExamViolation" (
    id text NOT NULL,
    "attemptId" text NOT NULL,
    type text NOT NULL,
    "timestamp" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public."ExamViolation" OWNER TO ox_p112_user;

--
-- Name: ExpenseVoucher; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."ExpenseVoucher" (
    id text NOT NULL,
    "institutionId" text NOT NULL,
    "branchId" text NOT NULL,
    "voucherNumber" text NOT NULL,
    category text NOT NULL,
    "payeeName" text NOT NULL,
    amount numeric(12,2) NOT NULL,
    description text NOT NULL,
    "paymentSource" text DEFAULT 'CASHBOX'::text NOT NULL,
    "cashboxId" text,
    "bankAccountId" text,
    status public."AdjustmentStatus" DEFAULT 'DRAFT'::public."AdjustmentStatus" NOT NULL,
    "preparedById" text NOT NULL,
    "approvedById" text,
    "disbursedById" text,
    "receiptAttachmentUrl" text,
    notes text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "approvedAt" timestamp(3) without time zone,
    "disbursedAt" timestamp(3) without time zone,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."ExpenseVoucher" OWNER TO ox_p112_user;

--
-- Name: ExternalExamAttempt; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."ExternalExamAttempt" (
    id text NOT NULL,
    "assessmentId" text NOT NULL,
    "studentName" text NOT NULL,
    phone text,
    "accessSessionId" text,
    "ipAddress" text,
    "userAgent" text,
    answers jsonb,
    score double precision,
    percentage double precision,
    status public."AttemptStatus" DEFAULT 'STARTED'::public."AttemptStatus" NOT NULL,
    "startedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "submittedAt" timestamp(3) without time zone,
    "expiresAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    "violationCount" integer DEFAULT 0 NOT NULL,
    "cheatingDetected" boolean DEFAULT false NOT NULL,
    "cheatingReason" text,
    "cheatingDetectedAt" timestamp(3) without time zone,
    violations jsonb
);


ALTER TABLE public."ExternalExamAttempt" OWNER TO ox_p112_user;

--
-- Name: FinancialAdjustment; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."FinancialAdjustment" (
    id text NOT NULL,
    "institutionId" text NOT NULL,
    "branchId" text NOT NULL,
    "accountId" text NOT NULL,
    "studentId" text NOT NULL,
    "agreementId" text,
    "adjustmentNumber" text NOT NULL,
    type public."AdjustmentType" NOT NULL,
    amount numeric(12,2) NOT NULL,
    reason text NOT NULL,
    status public."AdjustmentStatus" DEFAULT 'DRAFT'::public."AdjustmentStatus" NOT NULL,
    "preparedById" text NOT NULL,
    "approvedById" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "approvedAt" timestamp(3) without time zone,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."FinancialAdjustment" OWNER TO ox_p112_user;

--
-- Name: FinancialAuditEvent; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."FinancialAuditEvent" (
    id text NOT NULL,
    "institutionId" text NOT NULL,
    "branchId" text,
    "eventType" text NOT NULL,
    "actorUserId" text NOT NULL,
    "actorRole" text NOT NULL,
    "targetEntity" text NOT NULL,
    "targetEntityId" text NOT NULL,
    "oldState" jsonb,
    "newState" jsonb,
    metadata jsonb,
    "ipAddress" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public."FinancialAuditEvent" OWNER TO ox_p112_user;

--
-- Name: FinancialIdempotencyRecord; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."FinancialIdempotencyRecord" (
    id text NOT NULL,
    "institutionId" text NOT NULL,
    "idempotencyKey" text NOT NULL,
    "requestHash" text NOT NULL,
    "operationType" text NOT NULL,
    "responsePayload" jsonb NOT NULL,
    "statusCode" integer DEFAULT 200 NOT NULL,
    "expiresAt" timestamp(3) without time zone NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public."FinancialIdempotencyRecord" OWNER TO ox_p112_user;

--
-- Name: FinancialRestrictionHistory; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."FinancialRestrictionHistory" (
    id text NOT NULL,
    "institutionId" text NOT NULL,
    "branchId" text NOT NULL,
    "studentId" text NOT NULL,
    "obligationId" text,
    action public."RestrictionAction" NOT NULL,
    reason text NOT NULL,
    "relevantMonth" text NOT NULL,
    "outstandingAmount" numeric(12,2) NOT NULL,
    "triggeredBy" text DEFAULT 'SYSTEM_EVALUATION'::text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public."FinancialRestrictionHistory" OWNER TO ox_p112_user;

--
-- Name: GroupPricingAgreement; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."GroupPricingAgreement" (
    id text NOT NULL,
    "institutionId" text NOT NULL,
    "branchId" text,
    "centerGroupId" text,
    "courseId" text,
    code text NOT NULL,
    name text NOT NULL,
    "standardPrice" numeric(12,2) NOT NULL,
    "discountAmount" numeric(12,2) DEFAULT 0 NOT NULL,
    "effectivePrice" numeric(12,2) NOT NULL,
    currency text DEFAULT 'EGP'::text NOT NULL,
    "startDate" timestamp(3) without time zone NOT NULL,
    "endDate" timestamp(3) without time zone,
    "isActive" boolean DEFAULT true NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."GroupPricingAgreement" OWNER TO ox_p112_user;

--
-- Name: Homework; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."Homework" (
    id text NOT NULL,
    title text NOT NULL,
    "courseId" text NOT NULL,
    deadline timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    questions jsonb,
    "lessonId" text,
    "closeAt" timestamp(3) without time zone,
    duration integer,
    "openAt" timestamp(3) without time zone,
    type text DEFAULT 'NORMAL'::text NOT NULL,
    "videoId" text
);


ALTER TABLE public."Homework" OWNER TO ox_p112_user;

--
-- Name: Institution; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."Institution" (
    id text NOT NULL,
    name text NOT NULL,
    code text NOT NULL,
    status public."InstitutionStatus" DEFAULT 'ACTIVE'::public."InstitutionStatus" NOT NULL,
    "primaryManagerId" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    "deletedAt" timestamp(3) without time zone
);


ALTER TABLE public."Institution" OWNER TO ox_p112_user;

--
-- Name: Lesson; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."Lesson" (
    id text NOT NULL,
    title text NOT NULL,
    "videoUrl" text,
    "mediaGeneration" integer DEFAULT 0 NOT NULL,
    "activeMediaId" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "publishedAt" timestamp(3) without time zone,
    "courseId" text NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    "deletedAt" timestamp(3) without time zone,
    "pdfUrl" text
);


ALTER TABLE public."Lesson" OWNER TO ox_p112_user;

--
-- Name: LessonDeliveryEvidence; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."LessonDeliveryEvidence" (
    id text NOT NULL,
    "institutionId" text NOT NULL,
    "branchId" text NOT NULL,
    "lessonId" text NOT NULL,
    "centerGroupId" text NOT NULL,
    "teacherUserId" text NOT NULL,
    "supervisorUserId" text NOT NULL,
    "sessionNumber" integer NOT NULL,
    "deliveredAt" timestamp(3) without time zone NOT NULL,
    "certifiedAt" timestamp(3) without time zone NOT NULL,
    status public."EvidenceStatus" DEFAULT 'CERTIFIED'::public."EvidenceStatus" NOT NULL,
    "attendanceCount" integer DEFAULT 0 NOT NULL,
    "supervisorNotes" text,
    "digitalSignature" text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."LessonDeliveryEvidence" OWNER TO ox_p112_user;

--
-- Name: LessonQuiz; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."LessonQuiz" (
    id text NOT NULL,
    "lessonId" text NOT NULL,
    "timestampSec" double precision NOT NULL,
    question text NOT NULL,
    options text[],
    "correctAnswer" text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public."LessonQuiz" OWNER TO ox_p112_user;

--
-- Name: MonthlyFeePolicy; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."MonthlyFeePolicy" (
    id text NOT NULL,
    "institutionId" text NOT NULL,
    "branchId" text,
    "policyMode" public."PolicyMode" DEFAULT 'GLOBAL'::public."PolicyMode" NOT NULL,
    "gracePeriodDays" integer DEFAULT 5 NOT NULL,
    "isEnabled" boolean DEFAULT true NOT NULL,
    "configuredById" text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."MonthlyFeePolicy" OWNER TO ox_p112_user;

--
-- Name: MonthlyFeePolicyAudit; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."MonthlyFeePolicyAudit" (
    id text NOT NULL,
    "institutionId" text NOT NULL,
    "branchId" text,
    "previousMode" public."PolicyMode",
    "newMode" public."PolicyMode" NOT NULL,
    "previousDays" integer,
    "newDays" integer NOT NULL,
    "changedById" text NOT NULL,
    reason text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public."MonthlyFeePolicyAudit" OWNER TO ox_p112_user;

--
-- Name: Notification; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."Notification" (
    id text NOT NULL,
    "userId" text NOT NULL,
    title text NOT NULL,
    message text NOT NULL,
    type text NOT NULL,
    read boolean DEFAULT false NOT NULL,
    "readAt" timestamp(3) without time zone,
    metadata jsonb,
    "expiresAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public."Notification" OWNER TO ox_p112_user;

--
-- Name: Payment; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."Payment" (
    id text NOT NULL,
    "userId" text NOT NULL,
    "institutionId" text,
    "branchId" text,
    amount double precision NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    date timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "courseId" text,
    currency text DEFAULT 'EGP'::text NOT NULL,
    metadata jsonb,
    provider text,
    "providerOrderId" text,
    status public."PaymentStatus" DEFAULT 'PENDING'::public."PaymentStatus" NOT NULL
);


ALTER TABLE public."Payment" OWNER TO ox_p112_user;

--
-- Name: PriceAuditHistory; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."PriceAuditHistory" (
    id text NOT NULL,
    "teacherId" text NOT NULL,
    grade text NOT NULL,
    "previousPrice" double precision NOT NULL,
    "newPrice" double precision NOT NULL,
    "effectiveMonth" text NOT NULL,
    "changedById" text NOT NULL,
    reason text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public."PriceAuditHistory" OWNER TO ox_p112_user;

--
-- Name: PrimaryManagerInvitation; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."PrimaryManagerInvitation" (
    id text NOT NULL,
    "institutionId" text NOT NULL,
    email text NOT NULL,
    "tokenHash" text NOT NULL,
    status public."InvitationStatus" DEFAULT 'PENDING'::public."InvitationStatus" NOT NULL,
    "expiresAt" timestamp(3) without time zone NOT NULL,
    "acceptedAt" timestamp(3) without time zone,
    "acceptedByUserId" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public."PrimaryManagerInvitation" OWNER TO ox_p112_user;

--
-- Name: ProcessedMedia; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."ProcessedMedia" (
    id text NOT NULL,
    "institutionId" text,
    "lessonId" text,
    "mediaGeneration" integer NOT NULL,
    "sourceType" public."MediaSourceType" NOT NULL,
    "sourceFileId" text,
    "canonicalSource" text NOT NULL,
    "sourceUrlHash" character(64) NOT NULL,
    "storagePrefix" text NOT NULL,
    "masterPlaylistKey" text,
    renditions jsonb,
    "durationSeconds" integer,
    status public."ProcessedMediaStatus" DEFAULT 'PENDING'::public."ProcessedMediaStatus" NOT NULL,
    "fencingToken" bigint DEFAULT 0 NOT NULL,
    "workerId" text,
    "heartbeatAt" timestamp(3) without time zone,
    "retryCount" integer DEFAULT 0 NOT NULL,
    "errorMessage" text,
    "cleanupToken" bigint DEFAULT 0 NOT NULL,
    "cleanupWorkerId" text,
    "cleanupHeartbeatAt" timestamp(3) without time zone,
    "supersededAt" timestamp(3) without time zone,
    "completedAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."ProcessedMedia" OWNER TO ox_p112_user;

--
-- Name: QuestionBank; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."QuestionBank" (
    id text NOT NULL,
    text text NOT NULL,
    type text DEFAULT 'MCQ'::text NOT NULL,
    options jsonb NOT NULL,
    "correctAnswer" integer,
    explanation text,
    tag text,
    subject text,
    topic text,
    difficulty text,
    "academicLevel" public."AcademicLevel",
    country public."CountryCode",
    "educationLevel" public."EducationLevel",
    "gradeLevel" public."GradeLevel",
    "mathExpression" text,
    diagram jsonb,
    "solutionSteps" jsonb,
    given jsonb,
    required text,
    "generationLogic" jsonb,
    "solutionExplanation" text,
    "validationStatus" text,
    source text DEFAULT 'MANUAL'::text NOT NULL,
    "institutionId" text,
    "creatorId" text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."QuestionBank" OWNER TO ox_p112_user;

--
-- Name: RevenueRecognitionEntry; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."RevenueRecognitionEntry" (
    id text NOT NULL,
    "idempotencyKey" text NOT NULL,
    "institutionId" text NOT NULL,
    "branchId" text NOT NULL,
    "agreementId" text NOT NULL,
    "studentId" text NOT NULL,
    "evidenceId" text NOT NULL,
    "unitIndex" integer NOT NULL,
    "amountRecognized" numeric(12,2) NOT NULL,
    currency text DEFAULT 'EGP'::text NOT NULL,
    status public."RecognitionStatus" DEFAULT 'POSTED'::public."RecognitionStatus" NOT NULL,
    "recognizedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "reversedAt" timestamp(3) without time zone,
    "reversedByUserId" text,
    "reversalReason" text
);


ALTER TABLE public."RevenueRecognitionEntry" OWNER TO ox_p112_user;

--
-- Name: SavedMathSolution; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."SavedMathSolution" (
    id text NOT NULL,
    "studentId" text NOT NULL,
    problem text NOT NULL,
    solution jsonb NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."SavedMathSolution" OWNER TO ox_p112_user;

--
-- Name: StudentAuditLog; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."StudentAuditLog" (
    id text NOT NULL,
    "studentId" text NOT NULL,
    "eventType" text NOT NULL,
    "actorId" text NOT NULL,
    "actorRole" text NOT NULL,
    details jsonb NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public."StudentAuditLog" OWNER TO ox_p112_user;

--
-- Name: StudentFinancialAccount; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."StudentFinancialAccount" (
    id text NOT NULL,
    "institutionId" text NOT NULL,
    "studentId" text NOT NULL,
    "accountNumber" text NOT NULL,
    status public."FinancialAccountStatus" DEFAULT 'ACTIVE'::public."FinancialAccountStatus" NOT NULL,
    currency text DEFAULT 'EGP'::text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."StudentFinancialAccount" OWNER TO ox_p112_user;

--
-- Name: StudentFinancialAgreement; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."StudentFinancialAgreement" (
    id text NOT NULL,
    "institutionId" text NOT NULL,
    "branchId" text NOT NULL,
    "studentId" text NOT NULL,
    "accountId" text NOT NULL,
    "centerGroupId" text,
    "agreementNumber" text NOT NULL,
    "catalogPrice" numeric(12,2) NOT NULL,
    "discountAmount" numeric(12,2) DEFAULT 0 NOT NULL,
    "netAgreedPrice" numeric(12,2) NOT NULL,
    "physicalCampusAmount" numeric(12,2) NOT NULL,
    "digitalPlatformAmount" numeric(12,2) NOT NULL,
    "totalSessionsCount" integer NOT NULL,
    currency text DEFAULT 'EGP'::text NOT NULL,
    status public."AgreementStatus" DEFAULT 'ACTIVE'::public."AgreementStatus" NOT NULL,
    "termsNotes" text,
    "priorBranchId" text,
    "priorCenterGroupId" text,
    "transferredAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "activatedAt" timestamp(3) without time zone,
    "terminatedAt" timestamp(3) without time zone,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."StudentFinancialAgreement" OWNER TO ox_p112_user;

--
-- Name: StudentMonthlySubscription; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."StudentMonthlySubscription" (
    id text NOT NULL,
    "studentId" text NOT NULL,
    "teacherId" text NOT NULL,
    "branchId" text NOT NULL,
    "billingYear" integer NOT NULL,
    "billingMonth" integer NOT NULL,
    "amountDue" double precision NOT NULL,
    "amountPaid" double precision DEFAULT 0 NOT NULL,
    status text DEFAULT 'UNPAID'::text NOT NULL,
    "priceSnapshot" double precision NOT NULL,
    "discountAmount" double precision DEFAULT 0 NOT NULL,
    "discountReason" text,
    "discountAuthorizedById" text,
    "isExempt" boolean DEFAULT false NOT NULL,
    "exemptionReason" text,
    "exemptionAuthorizedById" text,
    "paidAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."StudentMonthlySubscription" OWNER TO ox_p112_user;

--
-- Name: StudentObligation; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."StudentObligation" (
    id text NOT NULL,
    "institutionId" text NOT NULL,
    "branchId" text NOT NULL,
    "studentId" text NOT NULL,
    "agreementId" text NOT NULL,
    "scheduleItemNumber" integer NOT NULL,
    "dueDate" timestamp(3) without time zone NOT NULL,
    "amountDue" numeric(12,2) NOT NULL,
    "amountCollected" numeric(12,2) DEFAULT 0 NOT NULL,
    status public."ObligationStatus" DEFAULT 'PENDING'::public."ObligationStatus" NOT NULL,
    title text,
    "isMonthlyFee" boolean DEFAULT false NOT NULL,
    "obligationType" public."ObligationType" DEFAULT 'TERM_FEE'::public."ObligationType" NOT NULL,
    "billingMonth" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."StudentObligation" OWNER TO ox_p112_user;

--
-- Name: StudentRiskHistory; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."StudentRiskHistory" (
    id text NOT NULL,
    "studentId" text NOT NULL,
    "lessonId" text NOT NULL,
    "riskLevel" text NOT NULL,
    "riskCode" text NOT NULL,
    "detectedAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "resolvedAt" timestamp(3) without time zone,
    "resolutionCode" text
);


ALTER TABLE public."StudentRiskHistory" OWNER TO ox_p112_user;

--
-- Name: StudentTeacher; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."StudentTeacher" (
    id text NOT NULL,
    "studentId" text NOT NULL,
    "teacherId" text NOT NULL,
    "creatorId" text NOT NULL,
    status text DEFAULT 'ACTIVE'::text NOT NULL,
    "accessStatus" public."FinancialAccessStatus" DEFAULT 'ACTIVE'::public."FinancialAccessStatus" NOT NULL,
    "exceptionActiveUntil" timestamp(3) without time zone,
    "exceptionReason" text,
    "exceptionGrantedById" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."StudentTeacher" OWNER TO ox_p112_user;

--
-- Name: Submission; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."Submission" (
    id text NOT NULL,
    "studentId" text NOT NULL,
    "homeworkId" text NOT NULL,
    grade double precision,
    url text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    answers jsonb
);


ALTER TABLE public."Submission" OWNER TO ox_p112_user;

--
-- Name: SubscriptionPayment; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."SubscriptionPayment" (
    id text NOT NULL,
    "branchId" text NOT NULL,
    "studentId" text NOT NULL,
    "accountantId" text NOT NULL,
    "totalAmount" double precision NOT NULL,
    "receivingMethod" text NOT NULL,
    status text DEFAULT 'CONFIRMED'::text NOT NULL,
    notes text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "cancelledAt" timestamp(3) without time zone,
    "cancelledById" text,
    "cancellationReason" text
);


ALTER TABLE public."SubscriptionPayment" OWNER TO ox_p112_user;

--
-- Name: SubscriptionPaymentItem; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."SubscriptionPaymentItem" (
    id text NOT NULL,
    "paymentId" text NOT NULL,
    "subscriptionId" text NOT NULL,
    month integer NOT NULL,
    year integer NOT NULL,
    amount double precision NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public."SubscriptionPaymentItem" OWNER TO ox_p112_user;

--
-- Name: TeacherGradePricing; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."TeacherGradePricing" (
    id text NOT NULL,
    "teacherId" text NOT NULL,
    grade text NOT NULL,
    price double precision NOT NULL,
    "effectiveMonth" text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."TeacherGradePricing" OWNER TO ox_p112_user;

--
-- Name: TeacherSettlement; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."TeacherSettlement" (
    id text NOT NULL,
    "institutionId" text NOT NULL,
    "teacherUserId" text NOT NULL,
    "settlementNumber" text NOT NULL,
    "periodMonth" integer NOT NULL,
    "periodYear" integer NOT NULL,
    "totalCollectedTuition" numeric(12,2) NOT NULL,
    "totalDeliveredSessions" integer DEFAULT 0 NOT NULL,
    "calculatedGrossEarnings" numeric(12,2) NOT NULL,
    "totalDeductions" numeric(12,2) DEFAULT 0 NOT NULL,
    "netPayable" numeric(12,2) NOT NULL,
    status text DEFAULT 'CALCULATED'::text NOT NULL,
    "preparedById" text NOT NULL,
    "approvedById" text,
    "disbursedAt" timestamp(3) without time zone,
    notes text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."TeacherSettlement" OWNER TO ox_p112_user;

--
-- Name: TeacherSubscriptionSetting; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."TeacherSubscriptionSetting" (
    "teacherId" text NOT NULL,
    "lastGraceDay" integer DEFAULT 5 NOT NULL,
    "lockDay" integer DEFAULT 6 NOT NULL,
    "lockMessageAr" text DEFAULT 'تم إيقاف الوصول مؤقتاً لعدم سداد الاشتراك الشهري. يرجى مراجعة إدارة الفرع.'::text NOT NULL,
    "lockMessageEn" text DEFAULT 'Access has been temporarily suspended due to unpaid monthly subscription. Please contact branch administration.'::text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL
);


ALTER TABLE public."TeacherSubscriptionSetting" OWNER TO ox_p112_user;

--
-- Name: TeacherTransferHistory; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."TeacherTransferHistory" (
    id text NOT NULL,
    "studentId" text NOT NULL,
    "fromTeacherId" text,
    "toTeacherId" text NOT NULL,
    "transferredById" text NOT NULL,
    reason text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public."TeacherTransferHistory" OWNER TO ox_p112_user;

--
-- Name: TemporaryAsset; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."TemporaryAsset" (
    id text NOT NULL,
    "storageKey" text NOT NULL,
    url text,
    "assessmentId" text,
    "questionId" text,
    "mimeType" text NOT NULL,
    "sizeBytes" integer NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "expiresAt" timestamp(3) without time zone,
    "deletedAt" timestamp(3) without time zone
);


ALTER TABLE public."TemporaryAsset" OWNER TO ox_p112_user;

--
-- Name: User; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."User" (
    id text NOT NULL,
    email text NOT NULL,
    password text NOT NULL,
    name text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "centerGroupId" text,
    "parentId" text,
    "institutionId" text,
    "branchId" text,
    "isPrimaryManager" boolean DEFAULT false NOT NULL,
    "mustChangePassword" boolean DEFAULT false NOT NULL,
    "deletedAt" timestamp(3) without time zone,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    role public."Role" NOT NULL,
    "academicLevel" public."AcademicLevel",
    country public."CountryCode",
    "educationLevel" public."EducationLevel",
    "gradeLevel" public."GradeLevel",
    language text DEFAULT 'ar'::text NOT NULL,
    phone text,
    "isGuest" boolean DEFAULT false NOT NULL,
    "financialAccessStatus" public."FinancialAccessStatus" DEFAULT 'ACTIVE'::public."FinancialAccessStatus" NOT NULL,
    theme text DEFAULT 'default'::text NOT NULL,
    "profilePictureUrl" text,
    "creatorId" text,
    "responsibleTeacherId" text
);


ALTER TABLE public."User" OWNER TO ox_p112_user;

--
-- Name: UserSession; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."UserSession" (
    id text NOT NULL,
    "userId" text NOT NULL,
    "deviceName" text,
    "ipAddress" text,
    "refreshTokenHash" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "lastActiveAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "revokedAt" timestamp(3) without time zone
);


ALTER TABLE public."UserSession" OWNER TO ox_p112_user;

--
-- Name: VideoProgress; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."VideoProgress" (
    id text NOT NULL,
    "studentId" text NOT NULL,
    "lessonId" text NOT NULL,
    watched boolean DEFAULT false NOT NULL,
    progress double precision DEFAULT 0 NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    "lastTimestamp" double precision DEFAULT 0 NOT NULL,
    "answeredQuizzes" jsonb,
    status text DEFAULT 'NOT_STARTED'::text NOT NULL,
    "firstOpenedAt" timestamp(3) without time zone,
    "firstActivityAt" timestamp(3) without time zone,
    "lastActivityAt" timestamp(3) without time zone,
    "lastProgressUpdateAt" timestamp(3) without time zone,
    "totalWatchTimeSec" integer DEFAULT 0 NOT NULL,
    "watchSessionsCount" integer DEFAULT 0 NOT NULL,
    "completedAt" timestamp(3) without time zone,
    "completionSource" text DEFAULT 'NONE'::text NOT NULL,
    "currentRiskLevel" text DEFAULT 'NONE'::text NOT NULL,
    "currentRiskCode" text,
    "riskDetectedAt" timestamp(3) without time zone
);


ALTER TABLE public."VideoProgress" OWNER TO ox_p112_user;

--
-- Name: VideoUpload; Type: TABLE; Schema: public; Owner: ox_p112_user
--

CREATE TABLE public."VideoUpload" (
    id text NOT NULL,
    "userId" text NOT NULL,
    filename text NOT NULL,
    "storagePath" text NOT NULL,
    status public."UploadStatus" DEFAULT 'PENDING'::public."UploadStatus" NOT NULL,
    "fileSize" bigint,
    "mimeType" text,
    "errorMessage" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "completedAt" timestamp(3) without time zone
);


ALTER TABLE public."VideoUpload" OWNER TO ox_p112_user;

--
-- Data for Name: Assessment; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."Assessment" (id, title, description, type, "courseId", "lessonId", "teacherId", "openAt", "closeAt", "durationMinutes", status, "totalPoints", questions, "passingScore", "showResult", randomization, "requiresCamera", "allowExternalStudents", "examAccessCode", "allowedIps", "createdAt", "updatedAt") FROM stdin;
b690db06-2a56-4e77-b4de-d19c7d90cb92	P112 Paid Course Quiz	\N	QUIZ	0db60800-b2f7-41b0-90ae-5271db00bc3a	\N	93125a16-d790-4070-b87d-0eb8b5a49f67	\N	\N	15	PUBLISHED	10	[{"id": "q1", "text": "What is 2+2?", "points": 10, "options": ["3", "4", "5"], "correctAnswer": "4"}]	\N	t	f	f	f	\N	\N	2026-12-15 19:42:04.376	2026-12-15 19:42:04.376
\.


--
-- Data for Name: AssessmentAttempt; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."AssessmentAttempt" (id, "assessmentId", "studentId", status, "startedAt", "expiresAt", "submittedAt", score, "totalPoints", percentage, answers, "createdAt", "updatedAt", "violationCount", "cheatingDetected", "cheatingReason", "cheatingDetectedAt", violations, "ipAddress", "userAgent") FROM stdin;
\.


--
-- Data for Name: Attendance; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."Attendance" (id, "studentId", date, status, "createdAt") FROM stdin;
\.


--
-- Data for Name: BankAccount; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."BankAccount" (id, "institutionId", "branchId", "bankName", "accountNumber", "accountHolder", iban, currency, "currentBalance", status, "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: BankTransaction; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."BankTransaction" (id, "institutionId", "bankAccountId", "referenceNumber", "transactionDate", amount, direction, status, "matchedCollectionId", "matchedExpenseId", "rawDescription", "matchedAt", "matchedByUserId", "createdAt") FROM stdin;
\.


--
-- Data for Name: Branch; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."Branch" (id, "institutionId", name, code, "isOnline", "isDefault", status, address, phone, "createdAt", "updatedAt", "deletedAt") FROM stdin;
58ba3a8a-b952-4f85-88c9-8ebba5011556	64fa12a1-62dd-476b-9688-a1d96187e28a	Main Branch A	P112-BR-A	f	f	ACTIVE	\N	\N	2026-12-15 19:42:01.737	2026-12-15 19:42:01.737	\N
9a1f013a-4586-43a5-a7fb-55b6c42e6157	708e18c2-387b-4871-aabf-e4fa8fdcc062	Main Branch B	P112-BR-B	f	f	ACTIVE	\N	\N	2026-12-15 19:42:01.911	2026-12-15 19:42:01.911	\N
\.


--
-- Data for Name: BranchReceiptCounter; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."BranchReceiptCounter" ("branchId", "lastSequence", "updatedAt") FROM stdin;
\.


--
-- Data for Name: BranchSequentialReceipt; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."BranchSequentialReceipt" (id, "branchId", "receiptNumber", "sequenceNumber", "paymentId", "studentId", "teacherId", "accountantId", amount, "receivingMethod", "monthsCovered", "pdfPath", "createdAt") FROM stdin;
\.


--
-- Data for Name: Cashbox; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."Cashbox" (id, "institutionId", "branchId", code, name, status, currency, "currentBalance", "assignedCashierId", "createdAt", "updatedAt", "deletedAt") FROM stdin;
\.


--
-- Data for Name: CashboxReconciliation; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."CashboxReconciliation" (id, "institutionId", "branchId", "cashboxId", "businessDate", "reconciledAt", "reconciledByUserId", "openingBalance", "totalCollections", "totalIncomingTransfers", "totalOutgoingTransfers", "totalExpenses", "expectedClosingBalance", "actualCountedClosingBalance", difference, status, notes) FROM stdin;
\.


--
-- Data for Name: CashboxTransaction; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."CashboxTransaction" (id, "institutionId", "branchId", "cashboxId", type, amount, "balanceAfter", "businessDate", "timestamp", "actorUserId", "actorRole", "referenceId", "referenceType", "counterpartCashboxId", "counterpartTransactionId", notes, status, "reversedAt", "reversedBy", "reversalReason") FROM stdin;
\.


--
-- Data for Name: CenterGroup; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."CenterGroup" (id, "institutionId", "branchId", "deletedAt", name, schedule, "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: ChatMessage; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."ChatMessage" (id, "sessionId", role, content, tokens, "createdAt") FROM stdin;
\.


--
-- Data for Name: ChatSession; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."ChatSession" (id, "userId", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: Collection; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."Collection" (id, "institutionId", "branchId", "cashboxId", "cashierUserId", "studentId", "obligationId", "receiptNumber", "amountCollected", "allocatedAmount", "unallocatedAmount", "paymentMethod", status, "collectedAt", notes, "reversedAt", "reversedByUserId", "reversalReason", "payerUserId", "payerName", "payerPhone", "receiptPdfUrl") FROM stdin;
\.


--
-- Data for Name: CollectionAllocation; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."CollectionAllocation" (id, "idempotencyKey", "institutionId", "branchId", "studentId", "agreementId", "collectionId", "obligationId", amount, "allocatedAt", "allocatedByUserId", status, notes, "reversedAt", "reversedByUserId", "reversalReason") FROM stdin;
\.


--
-- Data for Name: CollectionTender; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."CollectionTender" (id, "collectionId", "tenderType", amount, "cashboxId", "posTerminalId", "posAuthCode", "cardLastFour", "bankReferenceNumber", "createdAt") FROM stdin;
\.


--
-- Data for Name: Course; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."Course" (id, "institutionId", "branchId", "deletedAt", title, description, "createdAt", "teacherId", "updatedAt", category, price, status, "academicLevel", country, "educationLevel", "gradeLevel") FROM stdin;
0db60800-b2f7-41b0-90ae-5271db00bc3a	64fa12a1-62dd-476b-9688-a1d96187e28a	58ba3a8a-b952-4f85-88c9-8ebba5011556	\N	P112 Paid Algebra Course A	Paid course for P112 E2E	2026-12-15 19:42:04.058	93125a16-d790-4070-b87d-0eb8b5a49f67	2026-12-15 19:42:04.058	\N	500	PUBLISHED	\N	\N	\N	\N
13a0780e-ff9d-4f2a-b883-a684b516c4a6	64fa12a1-62dd-476b-9688-a1d96187e28a	58ba3a8a-b952-4f85-88c9-8ebba5011556	\N	P112 Free Calculus Course A	Free course for P112 E2E	2026-12-15 19:42:04.223	93125a16-d790-4070-b87d-0eb8b5a49f67	2026-12-15 19:42:04.223	\N	0	PUBLISHED	\N	\N	\N	\N
0fe153ab-5ce8-47dd-8578-027ab8069760	64fa12a1-62dd-476b-9688-a1d96187e28a	58ba3a8a-b952-4f85-88c9-8ebba5011556	\N	P112 Draft Geometry Course A	Draft course for P112 E2E	2026-12-15 19:42:04.288	93125a16-d790-4070-b87d-0eb8b5a49f67	2026-12-15 19:42:04.288	\N	200	DRAFT	\N	\N	\N	\N
7e3ba034-d09f-4ffa-9c3f-488e3856ad64	708e18c2-387b-4871-aabf-e4fa8fdcc062	9a1f013a-4586-43a5-a7fb-55b6c42e6157	\N	P112 Paid Course B	Cross-tenant course B	2026-12-15 19:42:04.34	72a886a3-4bb7-4524-ba34-e40d464b5db1	2026-12-15 19:42:04.34	\N	400	PUBLISHED	\N	\N	\N	\N
\.


--
-- Data for Name: CourseEnrollment; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."CourseEnrollment" (id, "studentId", "courseId", "createdAt") FROM stdin;
\.


--
-- Data for Name: DailyPlatformStats; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."DailyPlatformStats" (id, date, "usersCount", "activeUsers", "videosWatched", "examsCompleted", revenue, "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: Exam; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."Exam" (id, title, "courseId", duration, "createdAt", "updatedAt", questions, "requiresCamera", "endTime", "passingScore", randomization, "startTime", "instantGrading", "showResult", "totalPoints") FROM stdin;
\.


--
-- Data for Name: ExamAttempt; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."ExamAttempt" (id, "examId", score, status, "submittedAt", "isGraded", "totalPoints", percentage, "createdAt", "updatedAt", "studentId", answers) FROM stdin;
\.


--
-- Data for Name: ExamViolation; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."ExamViolation" (id, "attemptId", type, "timestamp") FROM stdin;
\.


--
-- Data for Name: ExpenseVoucher; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."ExpenseVoucher" (id, "institutionId", "branchId", "voucherNumber", category, "payeeName", amount, description, "paymentSource", "cashboxId", "bankAccountId", status, "preparedById", "approvedById", "disbursedById", "receiptAttachmentUrl", notes, "createdAt", "approvedAt", "disbursedAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: ExternalExamAttempt; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."ExternalExamAttempt" (id, "assessmentId", "studentName", phone, "accessSessionId", "ipAddress", "userAgent", answers, score, percentage, status, "startedAt", "submittedAt", "expiresAt", "createdAt", "updatedAt", "violationCount", "cheatingDetected", "cheatingReason", "cheatingDetectedAt", violations) FROM stdin;
\.


--
-- Data for Name: FinancialAdjustment; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."FinancialAdjustment" (id, "institutionId", "branchId", "accountId", "studentId", "agreementId", "adjustmentNumber", type, amount, reason, status, "preparedById", "approvedById", "createdAt", "approvedAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: FinancialAuditEvent; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."FinancialAuditEvent" (id, "institutionId", "branchId", "eventType", "actorUserId", "actorRole", "targetEntity", "targetEntityId", "oldState", "newState", metadata, "ipAddress", "createdAt") FROM stdin;
\.


--
-- Data for Name: FinancialIdempotencyRecord; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."FinancialIdempotencyRecord" (id, "institutionId", "idempotencyKey", "requestHash", "operationType", "responsePayload", "statusCode", "expiresAt", "createdAt") FROM stdin;
\.


--
-- Data for Name: FinancialRestrictionHistory; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."FinancialRestrictionHistory" (id, "institutionId", "branchId", "studentId", "obligationId", action, reason, "relevantMonth", "outstandingAmount", "triggeredBy", "createdAt") FROM stdin;
\.


--
-- Data for Name: GroupPricingAgreement; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."GroupPricingAgreement" (id, "institutionId", "branchId", "centerGroupId", "courseId", code, name, "standardPrice", "discountAmount", "effectivePrice", currency, "startDate", "endDate", "isActive", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: Homework; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."Homework" (id, title, "courseId", deadline, "createdAt", "updatedAt", questions, "lessonId", "closeAt", duration, "openAt", type, "videoId") FROM stdin;
\.


--
-- Data for Name: Institution; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."Institution" (id, name, code, status, "primaryManagerId", "createdAt", "updatedAt", "deletedAt") FROM stdin;
64fa12a1-62dd-476b-9688-a1d96187e28a	OX P112 Synthetic Academy A	OX-P112-A	ACTIVE	d8882f3f-6c2e-45c4-ac5d-87bdbd2b2596	2026-12-15 19:42:01.473	2026-12-15 19:42:03.822	\N
708e18c2-387b-4871-aabf-e4fa8fdcc062	OX P112 Synthetic Academy B	OX-P112-B	ACTIVE	72a886a3-4bb7-4524-ba34-e40d464b5db1	2026-12-15 19:42:01.874	2026-12-15 19:42:03.876	\N
\.


--
-- Data for Name: Lesson; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."Lesson" (id, title, "videoUrl", "mediaGeneration", "activeMediaId", "createdAt", "publishedAt", "courseId", "updatedAt", "deletedAt", "pdfUrl") FROM stdin;
\.


--
-- Data for Name: LessonDeliveryEvidence; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."LessonDeliveryEvidence" (id, "institutionId", "branchId", "lessonId", "centerGroupId", "teacherUserId", "supervisorUserId", "sessionNumber", "deliveredAt", "certifiedAt", status, "attendanceCount", "supervisorNotes", "digitalSignature", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: LessonQuiz; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."LessonQuiz" (id, "lessonId", "timestampSec", question, options, "correctAnswer", "createdAt") FROM stdin;
\.


--
-- Data for Name: MonthlyFeePolicy; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."MonthlyFeePolicy" (id, "institutionId", "branchId", "policyMode", "gracePeriodDays", "isEnabled", "configuredById", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: MonthlyFeePolicyAudit; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."MonthlyFeePolicyAudit" (id, "institutionId", "branchId", "previousMode", "newMode", "previousDays", "newDays", "changedById", reason, "createdAt") FROM stdin;
\.


--
-- Data for Name: Notification; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."Notification" (id, "userId", title, message, type, read, "readAt", metadata, "expiresAt", "createdAt") FROM stdin;
\.


--
-- Data for Name: Payment; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."Payment" (id, "userId", "institutionId", "branchId", amount, "createdAt", "updatedAt", date, "courseId", currency, metadata, provider, "providerOrderId", status) FROM stdin;
a73961c6-9992-46f3-ac49-14c1aa9352ac	3eb26f63-4d99-456e-878a-6eb3323f4663	64fa12a1-62dd-476b-9688-a1d96187e28a	58ba3a8a-b952-4f85-88c9-8ebba5011556	500	2026-12-15 19:43:35.59	2026-12-15 19:43:35.59	2026-12-15 19:43:35.59	0db60800-b2f7-41b0-90ae-5271db00bc3a	EGP	\N	stripe	pi_p112_live_course_1	PENDING
50fb7f85-fb02-4b7b-a304-ef8de40ba13c	a03b97aa-ccd1-44f9-89d1-37f08976ef40	64fa12a1-62dd-476b-9688-a1d96187e28a	58ba3a8a-b952-4f85-88c9-8ebba5011556	500	2026-12-15 19:43:36.388	2026-12-15 19:43:36.388	2026-12-15 19:43:36.388	0db60800-b2f7-41b0-90ae-5271db00bc3a	EGP	\N	stripe	pi_p112_live_analytics_1	PENDING
d9722f75-c56a-45a9-8369-e79a11136b92	3eb26f63-4d99-456e-878a-6eb3323f4663	64fa12a1-62dd-476b-9688-a1d96187e28a	58ba3a8a-b952-4f85-88c9-8ebba5011556	500	2026-12-15 19:43:36.464	2026-12-15 19:43:36.464	2026-12-15 19:43:36.464	0db60800-b2f7-41b0-90ae-5271db00bc3a	EGP	\N	paymob	pm_ord_p112_1	PENDING
f7bc2c55-8558-41c8-a627-cbc5d86c3432	3eb26f63-4d99-456e-878a-6eb3323f4663	64fa12a1-62dd-476b-9688-a1d96187e28a	58ba3a8a-b952-4f85-88c9-8ebba5011556	500	2026-12-15 19:46:18.68	2026-12-15 19:46:18.68	2026-12-15 19:46:18.68	0db60800-b2f7-41b0-90ae-5271db00bc3a	EGP	\N	stripe	pi_p112_live_course_1	PENDING
5f30a0e8-6954-49fd-8b81-f6c8db626a37	a03b97aa-ccd1-44f9-89d1-37f08976ef40	64fa12a1-62dd-476b-9688-a1d96187e28a	58ba3a8a-b952-4f85-88c9-8ebba5011556	500	2026-12-15 19:46:18.842	2026-12-15 19:46:18.842	2026-12-15 19:46:18.842	0db60800-b2f7-41b0-90ae-5271db00bc3a	EGP	\N	stripe	pi_p112_live_analytics_1	PENDING
09eceb74-6a97-45a9-92da-ba91f1512b10	3eb26f63-4d99-456e-878a-6eb3323f4663	64fa12a1-62dd-476b-9688-a1d96187e28a	58ba3a8a-b952-4f85-88c9-8ebba5011556	500	2026-12-15 19:46:23.934	2026-12-15 19:46:23.934	2026-12-15 19:46:23.934	0db60800-b2f7-41b0-90ae-5271db00bc3a	EGP	\N	paymob	pm_ord_p112_1	PENDING
\.


--
-- Data for Name: PriceAuditHistory; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."PriceAuditHistory" (id, "teacherId", grade, "previousPrice", "newPrice", "effectiveMonth", "changedById", reason, "createdAt") FROM stdin;
\.


--
-- Data for Name: PrimaryManagerInvitation; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."PrimaryManagerInvitation" (id, "institutionId", email, "tokenHash", status, "expiresAt", "acceptedAt", "acceptedByUserId", "createdAt") FROM stdin;
\.


--
-- Data for Name: ProcessedMedia; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."ProcessedMedia" (id, "institutionId", "lessonId", "mediaGeneration", "sourceType", "sourceFileId", "canonicalSource", "sourceUrlHash", "storagePrefix", "masterPlaylistKey", renditions, "durationSeconds", status, "fencingToken", "workerId", "heartbeatAt", "retryCount", "errorMessage", "cleanupToken", "cleanupWorkerId", "cleanupHeartbeatAt", "supersededAt", "completedAt", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: QuestionBank; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."QuestionBank" (id, text, type, options, "correctAnswer", explanation, tag, subject, topic, difficulty, "academicLevel", country, "educationLevel", "gradeLevel", "mathExpression", diagram, "solutionSteps", given, required, "generationLogic", "solutionExplanation", "validationStatus", source, "institutionId", "creatorId", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: RevenueRecognitionEntry; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."RevenueRecognitionEntry" (id, "idempotencyKey", "institutionId", "branchId", "agreementId", "studentId", "evidenceId", "unitIndex", "amountRecognized", currency, status, "recognizedAt", "reversedAt", "reversedByUserId", "reversalReason") FROM stdin;
\.


--
-- Data for Name: SavedMathSolution; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."SavedMathSolution" (id, "studentId", problem, solution, "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: StudentAuditLog; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."StudentAuditLog" (id, "studentId", "eventType", "actorId", "actorRole", details, "createdAt") FROM stdin;
\.


--
-- Data for Name: StudentFinancialAccount; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."StudentFinancialAccount" (id, "institutionId", "studentId", "accountNumber", status, currency, "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: StudentFinancialAgreement; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."StudentFinancialAgreement" (id, "institutionId", "branchId", "studentId", "accountId", "centerGroupId", "agreementNumber", "catalogPrice", "discountAmount", "netAgreedPrice", "physicalCampusAmount", "digitalPlatformAmount", "totalSessionsCount", currency, status, "termsNotes", "priorBranchId", "priorCenterGroupId", "transferredAt", "createdAt", "activatedAt", "terminatedAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: StudentMonthlySubscription; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."StudentMonthlySubscription" (id, "studentId", "teacherId", "branchId", "billingYear", "billingMonth", "amountDue", "amountPaid", status, "priceSnapshot", "discountAmount", "discountReason", "discountAuthorizedById", "isExempt", "exemptionReason", "exemptionAuthorizedById", "paidAt", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: StudentObligation; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."StudentObligation" (id, "institutionId", "branchId", "studentId", "agreementId", "scheduleItemNumber", "dueDate", "amountDue", "amountCollected", status, title, "isMonthlyFee", "obligationType", "billingMonth", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: StudentRiskHistory; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."StudentRiskHistory" (id, "studentId", "lessonId", "riskLevel", "riskCode", "detectedAt", "resolvedAt", "resolutionCode") FROM stdin;
\.


--
-- Data for Name: StudentTeacher; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."StudentTeacher" (id, "studentId", "teacherId", "creatorId", status, "accessStatus", "exceptionActiveUntil", "exceptionReason", "exceptionGrantedById", "createdAt", "updatedAt") FROM stdin;
35d63927-6270-4443-9f71-169ec45189b7	3eb26f63-4d99-456e-878a-6eb3323f4663	93125a16-d790-4070-b87d-0eb8b5a49f67	d8882f3f-6c2e-45c4-ac5d-87bdbd2b2596	ACTIVE	ACTIVE	\N	\N	\N	2026-12-15 19:42:03.947	2026-12-15 19:42:03.947
767e79e0-c1c8-4fa0-85ce-5d607746b6eb	a03b97aa-ccd1-44f9-89d1-37f08976ef40	93125a16-d790-4070-b87d-0eb8b5a49f67	d8882f3f-6c2e-45c4-ac5d-87bdbd2b2596	ACTIVE	ACTIVE	\N	\N	\N	2026-12-15 19:42:03.947	2026-12-15 19:42:03.947
\.


--
-- Data for Name: Submission; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."Submission" (id, "studentId", "homeworkId", grade, url, "createdAt", "updatedAt", answers) FROM stdin;
\.


--
-- Data for Name: SubscriptionPayment; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."SubscriptionPayment" (id, "branchId", "studentId", "accountantId", "totalAmount", "receivingMethod", status, notes, "createdAt", "cancelledAt", "cancelledById", "cancellationReason") FROM stdin;
\.


--
-- Data for Name: SubscriptionPaymentItem; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."SubscriptionPaymentItem" (id, "paymentId", "subscriptionId", month, year, amount, "createdAt") FROM stdin;
\.


--
-- Data for Name: TeacherGradePricing; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."TeacherGradePricing" (id, "teacherId", grade, price, "effectiveMonth", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: TeacherSettlement; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."TeacherSettlement" (id, "institutionId", "teacherUserId", "settlementNumber", "periodMonth", "periodYear", "totalCollectedTuition", "totalDeliveredSessions", "calculatedGrossEarnings", "totalDeductions", "netPayable", status, "preparedById", "approvedById", "disbursedAt", notes, "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: TeacherSubscriptionSetting; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."TeacherSubscriptionSetting" ("teacherId", "lastGraceDay", "lockDay", "lockMessageAr", "lockMessageEn", "createdAt", "updatedAt") FROM stdin;
\.


--
-- Data for Name: TeacherTransferHistory; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."TeacherTransferHistory" (id, "studentId", "fromTeacherId", "toTeacherId", "transferredById", reason, "createdAt") FROM stdin;
\.


--
-- Data for Name: TemporaryAsset; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."TemporaryAsset" (id, "storageKey", url, "assessmentId", "questionId", "mimeType", "sizeBytes", "createdAt", "expiresAt", "deletedAt") FROM stdin;
\.


--
-- Data for Name: User; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."User" (id, email, password, name, "createdAt", "centerGroupId", "parentId", "institutionId", "branchId", "isPrimaryManager", "mustChangePassword", "deletedAt", "updatedAt", role, "academicLevel", country, "educationLevel", "gradeLevel", language, phone, "isGuest", "financialAccessStatus", theme, "profilePictureUrl", "creatorId", "responsibleTeacherId") FROM stdin;
d8882f3f-6c2e-45c4-ac5d-87bdbd2b2596	p112.manager.a@ox-verify.invalid	$2a$10$JAKC5h9gZH8OagCU2eQf4uWptm9eGPHwIfwMGAtcbYfmV7aBP4Mle	P112 Primary Manager A	2026-12-15 19:42:02.146	\N	\N	64fa12a1-62dd-476b-9688-a1d96187e28a	58ba3a8a-b952-4f85-88c9-8ebba5011556	t	f	\N	2026-12-15 19:42:02.146	ADMIN	\N	\N	\N	\N	ar	\N	f	ACTIVE	default	\N	\N	\N
9dd9184a-63b8-4b59-a1f1-6ab89d2a1025	p112.nonpm.admin.a@ox-verify.invalid	$2a$10$p1p21xVf/6QZbOWXW.DU3.k/zCUMSg5OzeSeybUI8nfTvaDLbxEU6	P112 Non-PM Admin A	2026-12-15 19:42:02.321	\N	\N	64fa12a1-62dd-476b-9688-a1d96187e28a	58ba3a8a-b952-4f85-88c9-8ebba5011556	f	f	\N	2026-12-15 19:42:02.321	ADMIN	\N	\N	\N	\N	ar	\N	f	ACTIVE	default	\N	\N	\N
4f988b08-cf87-4581-bd35-04ea5e32f1fd	p112.legacy.pm.a@ox-verify.invalid	$2a$10$Itjx/dsDr6VsNUnUXj6mEOwCS1o2J7ed7a7WyznVhEwdAuCh1YfyG	P112 Legacy PM A	2026-12-15 19:42:02.527	\N	\N	64fa12a1-62dd-476b-9688-a1d96187e28a	58ba3a8a-b952-4f85-88c9-8ebba5011556	f	f	\N	2026-12-15 19:42:02.527	PRIMARY_MANAGER	\N	\N	\N	\N	ar	\N	f	ACTIVE	default	\N	\N	\N
a89dd566-2ea4-4b1d-947b-3e857d70f429	p112.accountant.a@ox-verify.invalid	$2a$10$mPCKm0PHR2GsmjNDWslXp.FtccKBBs4HFazctsAmnp7uwICT3Tomy	P112 Accountant A	2026-12-15 19:42:02.708	\N	\N	64fa12a1-62dd-476b-9688-a1d96187e28a	58ba3a8a-b952-4f85-88c9-8ebba5011556	f	f	\N	2026-12-15 19:42:02.708	ACCOUNTANT	\N	\N	\N	\N	ar	\N	f	ACTIVE	default	\N	\N	\N
93125a16-d790-4070-b87d-0eb8b5a49f67	p112.teacher.a@ox-verify.invalid	$2a$10$UJY7pCNDVcWDm4khC/QMGuLtd9OamvJU5n7v87ZZUVBKtdRQZTP8C	P112 Teacher A	2026-12-15 19:42:02.866	\N	\N	64fa12a1-62dd-476b-9688-a1d96187e28a	58ba3a8a-b952-4f85-88c9-8ebba5011556	f	f	\N	2026-12-15 19:42:02.866	TEACHER	\N	\N	\N	\N	ar	\N	f	ACTIVE	default	\N	\N	\N
3eb26f63-4d99-456e-878a-6eb3323f4663	p112.student.online.a@ox-verify.invalid	$2a$10$zJBxnjKHZoGQrhl3.LsWj.SCylyeNAVKRDhLVlbiRoSvnqPFYNYBS	P112 Online Student A	2026-12-15 19:42:03.082	\N	\N	64fa12a1-62dd-476b-9688-a1d96187e28a	58ba3a8a-b952-4f85-88c9-8ebba5011556	f	f	\N	2026-12-15 19:42:03.082	ONLINE_STUDENT	\N	\N	\N	\N	ar	\N	f	ACTIVE	default	\N	\N	\N
881d681c-18a6-4ea6-81e3-d0c0476fa52a	p112.parent.a@ox-verify.invalid	$2a$10$q3AYZrLFTfS57g6o0mSWlePQRaHg7q.lQF33sFF2U8A/r8rObMk2G	P112 Parent A	2026-12-15 19:42:03.377	\N	\N	64fa12a1-62dd-476b-9688-a1d96187e28a	58ba3a8a-b952-4f85-88c9-8ebba5011556	f	f	\N	2026-12-15 19:42:03.377	PARENT	\N	\N	\N	\N	ar	\N	f	ACTIVE	default	\N	\N	\N
f3af8be7-f4a3-4b62-9521-d70ef5be42ac	p112.disabled.student.a@ox-verify.invalid	$2a$10$wD2A80QRPaEJSkiGEVQ.wuRfQBBi3q358VptAyz5QEGILH3I.CbbK	P112 Disabled Student A	2026-12-15 19:42:03.527	\N	\N	64fa12a1-62dd-476b-9688-a1d96187e28a	58ba3a8a-b952-4f85-88c9-8ebba5011556	f	f	2026-12-15 19:42:01.948	2026-12-15 19:42:03.527	ONLINE_STUDENT	\N	\N	\N	\N	ar	\N	f	ACTIVE	default	\N	\N	\N
72a886a3-4bb7-4524-ba34-e40d464b5db1	p112.manager.b@example.test	$2a$10$NIJ9dlj..pJWc2TOb6OPJOPouVaX8n6JxzNmZW7KtnEuUbRx2BvdO	P112 Primary Manager B	2026-12-15 19:42:03.649	\N	\N	708e18c2-387b-4871-aabf-e4fa8fdcc062	9a1f013a-4586-43a5-a7fb-55b6c42e6157	t	f	\N	2026-12-15 19:42:03.649	ADMIN	\N	\N	\N	\N	ar	\N	f	ACTIVE	default	\N	\N	\N
071bcf76-e023-4dce-858e-30e1e9970a5b	p112.student.online.b@example.test	$2a$10$GqGLPUMZiNSUUdd9448d4.Us.h4p6RGSLUmSTQWB3gis67chX/AJe	P112 Online Student B	2026-12-15 19:42:03.786	\N	\N	708e18c2-387b-4871-aabf-e4fa8fdcc062	9a1f013a-4586-43a5-a7fb-55b6c42e6157	f	f	\N	2026-12-15 19:42:03.786	ONLINE_STUDENT	\N	\N	\N	\N	ar	\N	f	ACTIVE	default	\N	\N	\N
a03b97aa-ccd1-44f9-89d1-37f08976ef40	p112.student.center.a@ox-verify.invalid	$2a$10$INw4YhjkXBcSO0TqaYTauucTZWeOAOLMDSHAmvCIt1Srhi1KRMwi.	P112 Center Student A	2026-12-15 19:42:03.255	\N	881d681c-18a6-4ea6-81e3-d0c0476fa52a	64fa12a1-62dd-476b-9688-a1d96187e28a	58ba3a8a-b952-4f85-88c9-8ebba5011556	f	f	\N	2026-12-15 19:42:03.905	CENTER_STUDENT	\N	\N	\N	\N	ar	\N	f	ACTIVE	default	\N	\N	\N
\.


--
-- Data for Name: UserSession; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."UserSession" (id, "userId", "deviceName", "ipAddress", "refreshTokenHash", "createdAt", "lastActiveAt", "revokedAt") FROM stdin;
\.


--
-- Data for Name: VideoProgress; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."VideoProgress" (id, "studentId", "lessonId", watched, progress, "createdAt", "updatedAt", "lastTimestamp", "answeredQuizzes", status, "firstOpenedAt", "firstActivityAt", "lastActivityAt", "lastProgressUpdateAt", "totalWatchTimeSec", "watchSessionsCount", "completedAt", "completionSource", "currentRiskLevel", "currentRiskCode", "riskDetectedAt") FROM stdin;
\.


--
-- Data for Name: VideoUpload; Type: TABLE DATA; Schema: public; Owner: ox_p112_user
--

COPY public."VideoUpload" (id, "userId", filename, "storagePath", status, "fileSize", "mimeType", "errorMessage", "createdAt", "completedAt") FROM stdin;
\.


--
-- Name: AssessmentAttempt AssessmentAttempt_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."AssessmentAttempt"
    ADD CONSTRAINT "AssessmentAttempt_pkey" PRIMARY KEY (id);


--
-- Name: Assessment Assessment_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Assessment"
    ADD CONSTRAINT "Assessment_pkey" PRIMARY KEY (id);


--
-- Name: Attendance Attendance_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Attendance"
    ADD CONSTRAINT "Attendance_pkey" PRIMARY KEY (id);


--
-- Name: BankAccount BankAccount_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."BankAccount"
    ADD CONSTRAINT "BankAccount_pkey" PRIMARY KEY (id);


--
-- Name: BankTransaction BankTransaction_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."BankTransaction"
    ADD CONSTRAINT "BankTransaction_pkey" PRIMARY KEY (id);


--
-- Name: BranchReceiptCounter BranchReceiptCounter_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."BranchReceiptCounter"
    ADD CONSTRAINT "BranchReceiptCounter_pkey" PRIMARY KEY ("branchId");


--
-- Name: BranchSequentialReceipt BranchSequentialReceipt_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."BranchSequentialReceipt"
    ADD CONSTRAINT "BranchSequentialReceipt_pkey" PRIMARY KEY (id);


--
-- Name: Branch Branch_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Branch"
    ADD CONSTRAINT "Branch_pkey" PRIMARY KEY (id);


--
-- Name: CashboxReconciliation CashboxReconciliation_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."CashboxReconciliation"
    ADD CONSTRAINT "CashboxReconciliation_pkey" PRIMARY KEY (id);


--
-- Name: CashboxTransaction CashboxTransaction_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."CashboxTransaction"
    ADD CONSTRAINT "CashboxTransaction_pkey" PRIMARY KEY (id);


--
-- Name: Cashbox Cashbox_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Cashbox"
    ADD CONSTRAINT "Cashbox_pkey" PRIMARY KEY (id);


--
-- Name: CenterGroup CenterGroup_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."CenterGroup"
    ADD CONSTRAINT "CenterGroup_pkey" PRIMARY KEY (id);


--
-- Name: ChatMessage ChatMessage_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."ChatMessage"
    ADD CONSTRAINT "ChatMessage_pkey" PRIMARY KEY (id);


--
-- Name: ChatSession ChatSession_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."ChatSession"
    ADD CONSTRAINT "ChatSession_pkey" PRIMARY KEY (id);


--
-- Name: CollectionAllocation CollectionAllocation_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."CollectionAllocation"
    ADD CONSTRAINT "CollectionAllocation_pkey" PRIMARY KEY (id);


--
-- Name: CollectionTender CollectionTender_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."CollectionTender"
    ADD CONSTRAINT "CollectionTender_pkey" PRIMARY KEY (id);


--
-- Name: Collection Collection_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Collection"
    ADD CONSTRAINT "Collection_pkey" PRIMARY KEY (id);


--
-- Name: CourseEnrollment CourseEnrollment_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."CourseEnrollment"
    ADD CONSTRAINT "CourseEnrollment_pkey" PRIMARY KEY (id);


--
-- Name: Course Course_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Course"
    ADD CONSTRAINT "Course_pkey" PRIMARY KEY (id);


--
-- Name: DailyPlatformStats DailyPlatformStats_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."DailyPlatformStats"
    ADD CONSTRAINT "DailyPlatformStats_pkey" PRIMARY KEY (id);


--
-- Name: ExamAttempt ExamAttempt_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."ExamAttempt"
    ADD CONSTRAINT "ExamAttempt_pkey" PRIMARY KEY (id);


--
-- Name: ExamViolation ExamViolation_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."ExamViolation"
    ADD CONSTRAINT "ExamViolation_pkey" PRIMARY KEY (id);


--
-- Name: Exam Exam_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Exam"
    ADD CONSTRAINT "Exam_pkey" PRIMARY KEY (id);


--
-- Name: ExpenseVoucher ExpenseVoucher_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."ExpenseVoucher"
    ADD CONSTRAINT "ExpenseVoucher_pkey" PRIMARY KEY (id);


--
-- Name: ExternalExamAttempt ExternalExamAttempt_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."ExternalExamAttempt"
    ADD CONSTRAINT "ExternalExamAttempt_pkey" PRIMARY KEY (id);


--
-- Name: FinancialAdjustment FinancialAdjustment_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."FinancialAdjustment"
    ADD CONSTRAINT "FinancialAdjustment_pkey" PRIMARY KEY (id);


--
-- Name: FinancialAuditEvent FinancialAuditEvent_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."FinancialAuditEvent"
    ADD CONSTRAINT "FinancialAuditEvent_pkey" PRIMARY KEY (id);


--
-- Name: FinancialIdempotencyRecord FinancialIdempotencyRecord_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."FinancialIdempotencyRecord"
    ADD CONSTRAINT "FinancialIdempotencyRecord_pkey" PRIMARY KEY (id);


--
-- Name: FinancialRestrictionHistory FinancialRestrictionHistory_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."FinancialRestrictionHistory"
    ADD CONSTRAINT "FinancialRestrictionHistory_pkey" PRIMARY KEY (id);


--
-- Name: GroupPricingAgreement GroupPricingAgreement_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."GroupPricingAgreement"
    ADD CONSTRAINT "GroupPricingAgreement_pkey" PRIMARY KEY (id);


--
-- Name: Homework Homework_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Homework"
    ADD CONSTRAINT "Homework_pkey" PRIMARY KEY (id);


--
-- Name: Institution Institution_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Institution"
    ADD CONSTRAINT "Institution_pkey" PRIMARY KEY (id);


--
-- Name: LessonDeliveryEvidence LessonDeliveryEvidence_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."LessonDeliveryEvidence"
    ADD CONSTRAINT "LessonDeliveryEvidence_pkey" PRIMARY KEY (id);


--
-- Name: LessonQuiz LessonQuiz_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."LessonQuiz"
    ADD CONSTRAINT "LessonQuiz_pkey" PRIMARY KEY (id);


--
-- Name: Lesson Lesson_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Lesson"
    ADD CONSTRAINT "Lesson_pkey" PRIMARY KEY (id);


--
-- Name: MonthlyFeePolicyAudit MonthlyFeePolicyAudit_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."MonthlyFeePolicyAudit"
    ADD CONSTRAINT "MonthlyFeePolicyAudit_pkey" PRIMARY KEY (id);


--
-- Name: MonthlyFeePolicy MonthlyFeePolicy_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."MonthlyFeePolicy"
    ADD CONSTRAINT "MonthlyFeePolicy_pkey" PRIMARY KEY (id);


--
-- Name: Notification Notification_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Notification"
    ADD CONSTRAINT "Notification_pkey" PRIMARY KEY (id);


--
-- Name: Payment Payment_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Payment"
    ADD CONSTRAINT "Payment_pkey" PRIMARY KEY (id);


--
-- Name: PriceAuditHistory PriceAuditHistory_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."PriceAuditHistory"
    ADD CONSTRAINT "PriceAuditHistory_pkey" PRIMARY KEY (id);


--
-- Name: PrimaryManagerInvitation PrimaryManagerInvitation_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."PrimaryManagerInvitation"
    ADD CONSTRAINT "PrimaryManagerInvitation_pkey" PRIMARY KEY (id);


--
-- Name: ProcessedMedia ProcessedMedia_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."ProcessedMedia"
    ADD CONSTRAINT "ProcessedMedia_pkey" PRIMARY KEY (id);


--
-- Name: QuestionBank QuestionBank_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."QuestionBank"
    ADD CONSTRAINT "QuestionBank_pkey" PRIMARY KEY (id);


--
-- Name: RevenueRecognitionEntry RevenueRecognitionEntry_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."RevenueRecognitionEntry"
    ADD CONSTRAINT "RevenueRecognitionEntry_pkey" PRIMARY KEY (id);


--
-- Name: SavedMathSolution SavedMathSolution_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."SavedMathSolution"
    ADD CONSTRAINT "SavedMathSolution_pkey" PRIMARY KEY (id);


--
-- Name: StudentAuditLog StudentAuditLog_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."StudentAuditLog"
    ADD CONSTRAINT "StudentAuditLog_pkey" PRIMARY KEY (id);


--
-- Name: StudentFinancialAccount StudentFinancialAccount_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."StudentFinancialAccount"
    ADD CONSTRAINT "StudentFinancialAccount_pkey" PRIMARY KEY (id);


--
-- Name: StudentFinancialAgreement StudentFinancialAgreement_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."StudentFinancialAgreement"
    ADD CONSTRAINT "StudentFinancialAgreement_pkey" PRIMARY KEY (id);


--
-- Name: StudentMonthlySubscription StudentMonthlySubscription_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."StudentMonthlySubscription"
    ADD CONSTRAINT "StudentMonthlySubscription_pkey" PRIMARY KEY (id);


--
-- Name: StudentObligation StudentObligation_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."StudentObligation"
    ADD CONSTRAINT "StudentObligation_pkey" PRIMARY KEY (id);


--
-- Name: StudentRiskHistory StudentRiskHistory_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."StudentRiskHistory"
    ADD CONSTRAINT "StudentRiskHistory_pkey" PRIMARY KEY (id);


--
-- Name: StudentTeacher StudentTeacher_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."StudentTeacher"
    ADD CONSTRAINT "StudentTeacher_pkey" PRIMARY KEY (id);


--
-- Name: Submission Submission_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Submission"
    ADD CONSTRAINT "Submission_pkey" PRIMARY KEY (id);


--
-- Name: SubscriptionPaymentItem SubscriptionPaymentItem_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."SubscriptionPaymentItem"
    ADD CONSTRAINT "SubscriptionPaymentItem_pkey" PRIMARY KEY (id);


--
-- Name: SubscriptionPayment SubscriptionPayment_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."SubscriptionPayment"
    ADD CONSTRAINT "SubscriptionPayment_pkey" PRIMARY KEY (id);


--
-- Name: TeacherGradePricing TeacherGradePricing_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."TeacherGradePricing"
    ADD CONSTRAINT "TeacherGradePricing_pkey" PRIMARY KEY (id);


--
-- Name: TeacherSettlement TeacherSettlement_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."TeacherSettlement"
    ADD CONSTRAINT "TeacherSettlement_pkey" PRIMARY KEY (id);


--
-- Name: TeacherSubscriptionSetting TeacherSubscriptionSetting_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."TeacherSubscriptionSetting"
    ADD CONSTRAINT "TeacherSubscriptionSetting_pkey" PRIMARY KEY ("teacherId");


--
-- Name: TeacherTransferHistory TeacherTransferHistory_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."TeacherTransferHistory"
    ADD CONSTRAINT "TeacherTransferHistory_pkey" PRIMARY KEY (id);


--
-- Name: TemporaryAsset TemporaryAsset_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."TemporaryAsset"
    ADD CONSTRAINT "TemporaryAsset_pkey" PRIMARY KEY (id);


--
-- Name: UserSession UserSession_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."UserSession"
    ADD CONSTRAINT "UserSession_pkey" PRIMARY KEY (id);


--
-- Name: User User_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."User"
    ADD CONSTRAINT "User_pkey" PRIMARY KEY (id);


--
-- Name: VideoProgress VideoProgress_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."VideoProgress"
    ADD CONSTRAINT "VideoProgress_pkey" PRIMARY KEY (id);


--
-- Name: VideoUpload VideoUpload_pkey; Type: CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."VideoUpload"
    ADD CONSTRAINT "VideoUpload_pkey" PRIMARY KEY (id);


--
-- Name: AssessmentAttempt_assessmentId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "AssessmentAttempt_assessmentId_idx" ON public."AssessmentAttempt" USING btree ("assessmentId");


--
-- Name: AssessmentAttempt_studentId_assessmentId_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "AssessmentAttempt_studentId_assessmentId_key" ON public."AssessmentAttempt" USING btree ("studentId", "assessmentId");


--
-- Name: Assessment_examAccessCode_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "Assessment_examAccessCode_key" ON public."Assessment" USING btree ("examAccessCode");


--
-- Name: Attendance_date_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Attendance_date_idx" ON public."Attendance" USING btree (date);


--
-- Name: Attendance_studentId_date_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Attendance_studentId_date_idx" ON public."Attendance" USING btree ("studentId", date);


--
-- Name: Attendance_studentId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Attendance_studentId_idx" ON public."Attendance" USING btree ("studentId");


--
-- Name: BankAccount_branchId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "BankAccount_branchId_idx" ON public."BankAccount" USING btree ("branchId");


--
-- Name: BankAccount_institutionId_accountNumber_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "BankAccount_institutionId_accountNumber_key" ON public."BankAccount" USING btree ("institutionId", "accountNumber");


--
-- Name: BankAccount_institutionId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "BankAccount_institutionId_idx" ON public."BankAccount" USING btree ("institutionId");


--
-- Name: BankTransaction_bankAccountId_referenceNumber_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "BankTransaction_bankAccountId_referenceNumber_key" ON public."BankTransaction" USING btree ("bankAccountId", "referenceNumber");


--
-- Name: BankTransaction_institutionId_status_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "BankTransaction_institutionId_status_idx" ON public."BankTransaction" USING btree ("institutionId", status);


--
-- Name: BranchSequentialReceipt_branchId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "BranchSequentialReceipt_branchId_idx" ON public."BranchSequentialReceipt" USING btree ("branchId");


--
-- Name: BranchSequentialReceipt_branchId_sequenceNumber_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "BranchSequentialReceipt_branchId_sequenceNumber_key" ON public."BranchSequentialReceipt" USING btree ("branchId", "sequenceNumber");


--
-- Name: BranchSequentialReceipt_paymentId_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "BranchSequentialReceipt_paymentId_key" ON public."BranchSequentialReceipt" USING btree ("paymentId");


--
-- Name: BranchSequentialReceipt_receiptNumber_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "BranchSequentialReceipt_receiptNumber_key" ON public."BranchSequentialReceipt" USING btree ("receiptNumber");


--
-- Name: BranchSequentialReceipt_studentId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "BranchSequentialReceipt_studentId_idx" ON public."BranchSequentialReceipt" USING btree ("studentId");


--
-- Name: BranchSequentialReceipt_teacherId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "BranchSequentialReceipt_teacherId_idx" ON public."BranchSequentialReceipt" USING btree ("teacherId");


--
-- Name: Branch_institutionId_code_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "Branch_institutionId_code_key" ON public."Branch" USING btree ("institutionId", code);


--
-- Name: Branch_institutionId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Branch_institutionId_idx" ON public."Branch" USING btree ("institutionId");


--
-- Name: Branch_institutionId_isDefault_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Branch_institutionId_isDefault_idx" ON public."Branch" USING btree ("institutionId", "isDefault");


--
-- Name: Branch_institutionId_isOnline_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Branch_institutionId_isOnline_idx" ON public."Branch" USING btree ("institutionId", "isOnline");


--
-- Name: CashboxReconciliation_cashboxId_businessDate_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "CashboxReconciliation_cashboxId_businessDate_key" ON public."CashboxReconciliation" USING btree ("cashboxId", "businessDate");


--
-- Name: CashboxReconciliation_institutionId_businessDate_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "CashboxReconciliation_institutionId_businessDate_idx" ON public."CashboxReconciliation" USING btree ("institutionId", "businessDate");


--
-- Name: CashboxReconciliation_institutionId_status_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "CashboxReconciliation_institutionId_status_idx" ON public."CashboxReconciliation" USING btree ("institutionId", status);


--
-- Name: CashboxTransaction_actorUserId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "CashboxTransaction_actorUserId_idx" ON public."CashboxTransaction" USING btree ("actorUserId");


--
-- Name: CashboxTransaction_cashboxId_businessDate_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "CashboxTransaction_cashboxId_businessDate_idx" ON public."CashboxTransaction" USING btree ("cashboxId", "businessDate");


--
-- Name: CashboxTransaction_cashboxId_timestamp_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "CashboxTransaction_cashboxId_timestamp_idx" ON public."CashboxTransaction" USING btree ("cashboxId", "timestamp");


--
-- Name: CashboxTransaction_institutionId_cashboxId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "CashboxTransaction_institutionId_cashboxId_idx" ON public."CashboxTransaction" USING btree ("institutionId", "cashboxId");


--
-- Name: CashboxTransaction_referenceId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "CashboxTransaction_referenceId_idx" ON public."CashboxTransaction" USING btree ("referenceId");


--
-- Name: CashboxTransaction_status_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "CashboxTransaction_status_idx" ON public."CashboxTransaction" USING btree (status);


--
-- Name: Cashbox_institutionId_branchId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Cashbox_institutionId_branchId_idx" ON public."Cashbox" USING btree ("institutionId", "branchId");


--
-- Name: Cashbox_institutionId_code_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "Cashbox_institutionId_code_key" ON public."Cashbox" USING btree ("institutionId", code);


--
-- Name: Cashbox_institutionId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Cashbox_institutionId_idx" ON public."Cashbox" USING btree ("institutionId");


--
-- Name: Cashbox_status_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Cashbox_status_idx" ON public."Cashbox" USING btree (status);


--
-- Name: CenterGroup_branchId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "CenterGroup_branchId_idx" ON public."CenterGroup" USING btree ("branchId");


--
-- Name: CenterGroup_institutionId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "CenterGroup_institutionId_idx" ON public."CenterGroup" USING btree ("institutionId");


--
-- Name: CollectionAllocation_agreementId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "CollectionAllocation_agreementId_idx" ON public."CollectionAllocation" USING btree ("agreementId");


--
-- Name: CollectionAllocation_collectionId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "CollectionAllocation_collectionId_idx" ON public."CollectionAllocation" USING btree ("collectionId");


--
-- Name: CollectionAllocation_idempotencyKey_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "CollectionAllocation_idempotencyKey_key" ON public."CollectionAllocation" USING btree ("idempotencyKey");


--
-- Name: CollectionAllocation_institutionId_allocatedAt_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "CollectionAllocation_institutionId_allocatedAt_idx" ON public."CollectionAllocation" USING btree ("institutionId", "allocatedAt");


--
-- Name: CollectionAllocation_obligationId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "CollectionAllocation_obligationId_idx" ON public."CollectionAllocation" USING btree ("obligationId");


--
-- Name: CollectionAllocation_status_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "CollectionAllocation_status_idx" ON public."CollectionAllocation" USING btree (status);


--
-- Name: CollectionTender_cashboxId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "CollectionTender_cashboxId_idx" ON public."CollectionTender" USING btree ("cashboxId");


--
-- Name: CollectionTender_collectionId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "CollectionTender_collectionId_idx" ON public."CollectionTender" USING btree ("collectionId");


--
-- Name: Collection_cashboxId_collectedAt_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Collection_cashboxId_collectedAt_idx" ON public."Collection" USING btree ("cashboxId", "collectedAt");


--
-- Name: Collection_cashierUserId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Collection_cashierUserId_idx" ON public."Collection" USING btree ("cashierUserId");


--
-- Name: Collection_institutionId_collectedAt_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Collection_institutionId_collectedAt_idx" ON public."Collection" USING btree ("institutionId", "collectedAt");


--
-- Name: Collection_institutionId_receiptNumber_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "Collection_institutionId_receiptNumber_key" ON public."Collection" USING btree ("institutionId", "receiptNumber");


--
-- Name: Collection_status_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Collection_status_idx" ON public."Collection" USING btree (status);


--
-- Name: Collection_studentId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Collection_studentId_idx" ON public."Collection" USING btree ("studentId");


--
-- Name: CourseEnrollment_courseId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "CourseEnrollment_courseId_idx" ON public."CourseEnrollment" USING btree ("courseId");


--
-- Name: CourseEnrollment_studentId_courseId_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "CourseEnrollment_studentId_courseId_key" ON public."CourseEnrollment" USING btree ("studentId", "courseId");


--
-- Name: CourseEnrollment_studentId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "CourseEnrollment_studentId_idx" ON public."CourseEnrollment" USING btree ("studentId");


--
-- Name: Course_branchId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Course_branchId_idx" ON public."Course" USING btree ("branchId");


--
-- Name: Course_institutionId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Course_institutionId_idx" ON public."Course" USING btree ("institutionId");


--
-- Name: Course_teacherId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Course_teacherId_idx" ON public."Course" USING btree ("teacherId");


--
-- Name: DailyPlatformStats_date_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "DailyPlatformStats_date_idx" ON public."DailyPlatformStats" USING btree (date);


--
-- Name: DailyPlatformStats_date_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "DailyPlatformStats_date_key" ON public."DailyPlatformStats" USING btree (date);


--
-- Name: ExamAttempt_examId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "ExamAttempt_examId_idx" ON public."ExamAttempt" USING btree ("examId");


--
-- Name: ExamAttempt_studentId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "ExamAttempt_studentId_idx" ON public."ExamAttempt" USING btree ("studentId");


--
-- Name: ExamViolation_attemptId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "ExamViolation_attemptId_idx" ON public."ExamViolation" USING btree ("attemptId");


--
-- Name: ExpenseVoucher_institutionId_branchId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "ExpenseVoucher_institutionId_branchId_idx" ON public."ExpenseVoucher" USING btree ("institutionId", "branchId");


--
-- Name: ExpenseVoucher_institutionId_voucherNumber_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "ExpenseVoucher_institutionId_voucherNumber_key" ON public."ExpenseVoucher" USING btree ("institutionId", "voucherNumber");


--
-- Name: ExpenseVoucher_preparedById_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "ExpenseVoucher_preparedById_idx" ON public."ExpenseVoucher" USING btree ("preparedById");


--
-- Name: ExpenseVoucher_status_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "ExpenseVoucher_status_idx" ON public."ExpenseVoucher" USING btree (status);


--
-- Name: ExternalExamAttempt_accessSessionId_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "ExternalExamAttempt_accessSessionId_key" ON public."ExternalExamAttempt" USING btree ("accessSessionId");


--
-- Name: ExternalExamAttempt_assessmentId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "ExternalExamAttempt_assessmentId_idx" ON public."ExternalExamAttempt" USING btree ("assessmentId");


--
-- Name: ExternalExamAttempt_createdAt_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "ExternalExamAttempt_createdAt_idx" ON public."ExternalExamAttempt" USING btree ("createdAt");


--
-- Name: ExternalExamAttempt_status_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "ExternalExamAttempt_status_idx" ON public."ExternalExamAttempt" USING btree (status);


--
-- Name: ExternalExamAttempt_studentName_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "ExternalExamAttempt_studentName_idx" ON public."ExternalExamAttempt" USING btree ("studentName");


--
-- Name: FinancialAdjustment_accountId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "FinancialAdjustment_accountId_idx" ON public."FinancialAdjustment" USING btree ("accountId");


--
-- Name: FinancialAdjustment_institutionId_adjustmentNumber_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "FinancialAdjustment_institutionId_adjustmentNumber_key" ON public."FinancialAdjustment" USING btree ("institutionId", "adjustmentNumber");


--
-- Name: FinancialAdjustment_institutionId_status_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "FinancialAdjustment_institutionId_status_idx" ON public."FinancialAdjustment" USING btree ("institutionId", status);


--
-- Name: FinancialAdjustment_studentId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "FinancialAdjustment_studentId_idx" ON public."FinancialAdjustment" USING btree ("studentId");


--
-- Name: FinancialAuditEvent_actorUserId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "FinancialAuditEvent_actorUserId_idx" ON public."FinancialAuditEvent" USING btree ("actorUserId");


--
-- Name: FinancialAuditEvent_institutionId_createdAt_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "FinancialAuditEvent_institutionId_createdAt_idx" ON public."FinancialAuditEvent" USING btree ("institutionId", "createdAt");


--
-- Name: FinancialAuditEvent_targetEntity_targetEntityId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "FinancialAuditEvent_targetEntity_targetEntityId_idx" ON public."FinancialAuditEvent" USING btree ("targetEntity", "targetEntityId");


--
-- Name: FinancialIdempotencyRecord_expiresAt_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "FinancialIdempotencyRecord_expiresAt_idx" ON public."FinancialIdempotencyRecord" USING btree ("expiresAt");


--
-- Name: FinancialIdempotencyRecord_institutionId_idempotencyKey_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "FinancialIdempotencyRecord_institutionId_idempotencyKey_key" ON public."FinancialIdempotencyRecord" USING btree ("institutionId", "idempotencyKey");


--
-- Name: FinancialIdempotencyRecord_operationType_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "FinancialIdempotencyRecord_operationType_idx" ON public."FinancialIdempotencyRecord" USING btree ("operationType");


--
-- Name: FinancialRestrictionHistory_institutionId_action_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "FinancialRestrictionHistory_institutionId_action_idx" ON public."FinancialRestrictionHistory" USING btree ("institutionId", action);


--
-- Name: FinancialRestrictionHistory_institutionId_studentId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "FinancialRestrictionHistory_institutionId_studentId_idx" ON public."FinancialRestrictionHistory" USING btree ("institutionId", "studentId");


--
-- Name: FinancialRestrictionHistory_relevantMonth_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "FinancialRestrictionHistory_relevantMonth_idx" ON public."FinancialRestrictionHistory" USING btree ("relevantMonth");


--
-- Name: GroupPricingAgreement_centerGroupId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "GroupPricingAgreement_centerGroupId_idx" ON public."GroupPricingAgreement" USING btree ("centerGroupId");


--
-- Name: GroupPricingAgreement_courseId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "GroupPricingAgreement_courseId_idx" ON public."GroupPricingAgreement" USING btree ("courseId");


--
-- Name: GroupPricingAgreement_institutionId_code_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "GroupPricingAgreement_institutionId_code_key" ON public."GroupPricingAgreement" USING btree ("institutionId", code);


--
-- Name: GroupPricingAgreement_institutionId_isActive_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "GroupPricingAgreement_institutionId_isActive_idx" ON public."GroupPricingAgreement" USING btree ("institutionId", "isActive");


--
-- Name: Institution_code_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "Institution_code_key" ON public."Institution" USING btree (code);


--
-- Name: Institution_primaryManagerId_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "Institution_primaryManagerId_key" ON public."Institution" USING btree ("primaryManagerId");


--
-- Name: LessonDeliveryEvidence_institutionId_branchId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "LessonDeliveryEvidence_institutionId_branchId_idx" ON public."LessonDeliveryEvidence" USING btree ("institutionId", "branchId");


--
-- Name: LessonDeliveryEvidence_institutionId_deliveredAt_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "LessonDeliveryEvidence_institutionId_deliveredAt_idx" ON public."LessonDeliveryEvidence" USING btree ("institutionId", "deliveredAt");


--
-- Name: LessonDeliveryEvidence_lessonId_centerGroupId_deliveredAt_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "LessonDeliveryEvidence_lessonId_centerGroupId_deliveredAt_key" ON public."LessonDeliveryEvidence" USING btree ("lessonId", "centerGroupId", "deliveredAt");


--
-- Name: LessonDeliveryEvidence_status_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "LessonDeliveryEvidence_status_idx" ON public."LessonDeliveryEvidence" USING btree (status);


--
-- Name: Lesson_activeMediaId_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "Lesson_activeMediaId_key" ON public."Lesson" USING btree ("activeMediaId");


--
-- Name: Lesson_courseId_deletedAt_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Lesson_courseId_deletedAt_idx" ON public."Lesson" USING btree ("courseId", "deletedAt");


--
-- Name: Lesson_courseId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Lesson_courseId_idx" ON public."Lesson" USING btree ("courseId");


--
-- Name: MonthlyFeePolicyAudit_institutionId_createdAt_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "MonthlyFeePolicyAudit_institutionId_createdAt_idx" ON public."MonthlyFeePolicyAudit" USING btree ("institutionId", "createdAt");


--
-- Name: MonthlyFeePolicy_institutionId_branchId_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "MonthlyFeePolicy_institutionId_branchId_key" ON public."MonthlyFeePolicy" USING btree ("institutionId", "branchId");


--
-- Name: MonthlyFeePolicy_institutionId_policyMode_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "MonthlyFeePolicy_institutionId_policyMode_idx" ON public."MonthlyFeePolicy" USING btree ("institutionId", "policyMode");


--
-- Name: Notification_userId_createdAt_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Notification_userId_createdAt_idx" ON public."Notification" USING btree ("userId", "createdAt");


--
-- Name: Notification_userId_read_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Notification_userId_read_idx" ON public."Notification" USING btree ("userId", read);


--
-- Name: Payment_branchId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Payment_branchId_idx" ON public."Payment" USING btree ("branchId");


--
-- Name: Payment_createdAt_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Payment_createdAt_idx" ON public."Payment" USING btree ("createdAt");


--
-- Name: Payment_institutionId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Payment_institutionId_idx" ON public."Payment" USING btree ("institutionId");


--
-- Name: Payment_providerOrderId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Payment_providerOrderId_idx" ON public."Payment" USING btree ("providerOrderId");


--
-- Name: Payment_userId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Payment_userId_idx" ON public."Payment" USING btree ("userId");


--
-- Name: PriceAuditHistory_teacherId_grade_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "PriceAuditHistory_teacherId_grade_idx" ON public."PriceAuditHistory" USING btree ("teacherId", grade);


--
-- Name: PrimaryManagerInvitation_institutionId_email_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "PrimaryManagerInvitation_institutionId_email_key" ON public."PrimaryManagerInvitation" USING btree ("institutionId", email);


--
-- Name: PrimaryManagerInvitation_institutionId_status_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "PrimaryManagerInvitation_institutionId_status_idx" ON public."PrimaryManagerInvitation" USING btree ("institutionId", status);


--
-- Name: PrimaryManagerInvitation_tokenHash_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "PrimaryManagerInvitation_tokenHash_idx" ON public."PrimaryManagerInvitation" USING btree ("tokenHash");


--
-- Name: PrimaryManagerInvitation_tokenHash_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "PrimaryManagerInvitation_tokenHash_key" ON public."PrimaryManagerInvitation" USING btree ("tokenHash");


--
-- Name: ProcessedMedia_institutionId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "ProcessedMedia_institutionId_idx" ON public."ProcessedMedia" USING btree ("institutionId");


--
-- Name: ProcessedMedia_lessonId_mediaGeneration_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "ProcessedMedia_lessonId_mediaGeneration_key" ON public."ProcessedMedia" USING btree ("lessonId", "mediaGeneration");


--
-- Name: ProcessedMedia_sourceUrlHash_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "ProcessedMedia_sourceUrlHash_idx" ON public."ProcessedMedia" USING btree ("sourceUrlHash");


--
-- Name: ProcessedMedia_status_cleanupHeartbeatAt_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "ProcessedMedia_status_cleanupHeartbeatAt_idx" ON public."ProcessedMedia" USING btree (status, "cleanupHeartbeatAt");


--
-- Name: ProcessedMedia_status_heartbeatAt_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "ProcessedMedia_status_heartbeatAt_idx" ON public."ProcessedMedia" USING btree (status, "heartbeatAt");


--
-- Name: ProcessedMedia_status_supersededAt_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "ProcessedMedia_status_supersededAt_idx" ON public."ProcessedMedia" USING btree (status, "supersededAt");


--
-- Name: QuestionBank_institutionId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "QuestionBank_institutionId_idx" ON public."QuestionBank" USING btree ("institutionId");


--
-- Name: RevenueRecognitionEntry_agreementId_recognizedAt_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "RevenueRecognitionEntry_agreementId_recognizedAt_idx" ON public."RevenueRecognitionEntry" USING btree ("agreementId", "recognizedAt");


--
-- Name: RevenueRecognitionEntry_evidenceId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "RevenueRecognitionEntry_evidenceId_idx" ON public."RevenueRecognitionEntry" USING btree ("evidenceId");


--
-- Name: RevenueRecognitionEntry_idempotencyKey_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "RevenueRecognitionEntry_idempotencyKey_key" ON public."RevenueRecognitionEntry" USING btree ("idempotencyKey");


--
-- Name: RevenueRecognitionEntry_institutionId_evidenceId_studentId_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "RevenueRecognitionEntry_institutionId_evidenceId_studentId_key" ON public."RevenueRecognitionEntry" USING btree ("institutionId", "evidenceId", "studentId");


--
-- Name: RevenueRecognitionEntry_institutionId_studentId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "RevenueRecognitionEntry_institutionId_studentId_idx" ON public."RevenueRecognitionEntry" USING btree ("institutionId", "studentId");


--
-- Name: RevenueRecognitionEntry_status_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "RevenueRecognitionEntry_status_idx" ON public."RevenueRecognitionEntry" USING btree (status);


--
-- Name: StudentAuditLog_createdAt_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "StudentAuditLog_createdAt_idx" ON public."StudentAuditLog" USING btree ("createdAt");


--
-- Name: StudentAuditLog_eventType_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "StudentAuditLog_eventType_idx" ON public."StudentAuditLog" USING btree ("eventType");


--
-- Name: StudentAuditLog_studentId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "StudentAuditLog_studentId_idx" ON public."StudentAuditLog" USING btree ("studentId");


--
-- Name: StudentFinancialAccount_institutionId_accountNumber_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "StudentFinancialAccount_institutionId_accountNumber_key" ON public."StudentFinancialAccount" USING btree ("institutionId", "accountNumber");


--
-- Name: StudentFinancialAccount_institutionId_studentId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "StudentFinancialAccount_institutionId_studentId_idx" ON public."StudentFinancialAccount" USING btree ("institutionId", "studentId");


--
-- Name: StudentFinancialAccount_institutionId_studentId_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "StudentFinancialAccount_institutionId_studentId_key" ON public."StudentFinancialAccount" USING btree ("institutionId", "studentId");


--
-- Name: StudentFinancialAccount_status_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "StudentFinancialAccount_status_idx" ON public."StudentFinancialAccount" USING btree (status);


--
-- Name: StudentFinancialAgreement_branchId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "StudentFinancialAgreement_branchId_idx" ON public."StudentFinancialAgreement" USING btree ("branchId");


--
-- Name: StudentFinancialAgreement_centerGroupId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "StudentFinancialAgreement_centerGroupId_idx" ON public."StudentFinancialAgreement" USING btree ("centerGroupId");


--
-- Name: StudentFinancialAgreement_institutionId_agreementNumber_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "StudentFinancialAgreement_institutionId_agreementNumber_key" ON public."StudentFinancialAgreement" USING btree ("institutionId", "agreementNumber");


--
-- Name: StudentFinancialAgreement_institutionId_status_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "StudentFinancialAgreement_institutionId_status_idx" ON public."StudentFinancialAgreement" USING btree ("institutionId", status);


--
-- Name: StudentFinancialAgreement_institutionId_studentId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "StudentFinancialAgreement_institutionId_studentId_idx" ON public."StudentFinancialAgreement" USING btree ("institutionId", "studentId");


--
-- Name: StudentMonthlySubscription_branchId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "StudentMonthlySubscription_branchId_idx" ON public."StudentMonthlySubscription" USING btree ("branchId");


--
-- Name: StudentMonthlySubscription_status_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "StudentMonthlySubscription_status_idx" ON public."StudentMonthlySubscription" USING btree (status);


--
-- Name: StudentMonthlySubscription_studentId_teacherId_billingYear__key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "StudentMonthlySubscription_studentId_teacherId_billingYear__key" ON public."StudentMonthlySubscription" USING btree ("studentId", "teacherId", "billingYear", "billingMonth");


--
-- Name: StudentMonthlySubscription_studentId_teacherId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "StudentMonthlySubscription_studentId_teacherId_idx" ON public."StudentMonthlySubscription" USING btree ("studentId", "teacherId");


--
-- Name: StudentObligation_agreementId_scheduleItemNumber_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "StudentObligation_agreementId_scheduleItemNumber_key" ON public."StudentObligation" USING btree ("agreementId", "scheduleItemNumber");


--
-- Name: StudentObligation_institutionId_dueDate_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "StudentObligation_institutionId_dueDate_idx" ON public."StudentObligation" USING btree ("institutionId", "dueDate");


--
-- Name: StudentObligation_institutionId_status_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "StudentObligation_institutionId_status_idx" ON public."StudentObligation" USING btree ("institutionId", status);


--
-- Name: StudentObligation_studentId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "StudentObligation_studentId_idx" ON public."StudentObligation" USING btree ("studentId");


--
-- Name: StudentTeacher_accessStatus_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "StudentTeacher_accessStatus_idx" ON public."StudentTeacher" USING btree ("accessStatus");


--
-- Name: StudentTeacher_studentId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "StudentTeacher_studentId_idx" ON public."StudentTeacher" USING btree ("studentId");


--
-- Name: StudentTeacher_studentId_teacherId_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "StudentTeacher_studentId_teacherId_key" ON public."StudentTeacher" USING btree ("studentId", "teacherId");


--
-- Name: StudentTeacher_teacherId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "StudentTeacher_teacherId_idx" ON public."StudentTeacher" USING btree ("teacherId");


--
-- Name: Submission_homeworkId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Submission_homeworkId_idx" ON public."Submission" USING btree ("homeworkId");


--
-- Name: Submission_studentId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "Submission_studentId_idx" ON public."Submission" USING btree ("studentId");


--
-- Name: SubscriptionPaymentItem_paymentId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "SubscriptionPaymentItem_paymentId_idx" ON public."SubscriptionPaymentItem" USING btree ("paymentId");


--
-- Name: SubscriptionPaymentItem_subscriptionId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "SubscriptionPaymentItem_subscriptionId_idx" ON public."SubscriptionPaymentItem" USING btree ("subscriptionId");


--
-- Name: SubscriptionPayment_accountantId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "SubscriptionPayment_accountantId_idx" ON public."SubscriptionPayment" USING btree ("accountantId");


--
-- Name: SubscriptionPayment_branchId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "SubscriptionPayment_branchId_idx" ON public."SubscriptionPayment" USING btree ("branchId");


--
-- Name: SubscriptionPayment_studentId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "SubscriptionPayment_studentId_idx" ON public."SubscriptionPayment" USING btree ("studentId");


--
-- Name: TeacherGradePricing_teacherId_grade_effectiveMonth_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "TeacherGradePricing_teacherId_grade_effectiveMonth_key" ON public."TeacherGradePricing" USING btree ("teacherId", grade, "effectiveMonth");


--
-- Name: TeacherGradePricing_teacherId_grade_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "TeacherGradePricing_teacherId_grade_idx" ON public."TeacherGradePricing" USING btree ("teacherId", grade);


--
-- Name: TeacherSettlement_institutionId_settlementNumber_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "TeacherSettlement_institutionId_settlementNumber_key" ON public."TeacherSettlement" USING btree ("institutionId", "settlementNumber");


--
-- Name: TeacherSettlement_institutionId_teacherUserId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "TeacherSettlement_institutionId_teacherUserId_idx" ON public."TeacherSettlement" USING btree ("institutionId", "teacherUserId");


--
-- Name: TeacherSettlement_periodYear_periodMonth_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "TeacherSettlement_periodYear_periodMonth_idx" ON public."TeacherSettlement" USING btree ("periodYear", "periodMonth");


--
-- Name: TeacherTransferHistory_studentId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "TeacherTransferHistory_studentId_idx" ON public."TeacherTransferHistory" USING btree ("studentId");


--
-- Name: TeacherTransferHistory_toTeacherId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "TeacherTransferHistory_toTeacherId_idx" ON public."TeacherTransferHistory" USING btree ("toTeacherId");


--
-- Name: TemporaryAsset_assessmentId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "TemporaryAsset_assessmentId_idx" ON public."TemporaryAsset" USING btree ("assessmentId");


--
-- Name: TemporaryAsset_createdAt_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "TemporaryAsset_createdAt_idx" ON public."TemporaryAsset" USING btree ("createdAt");


--
-- Name: TemporaryAsset_deletedAt_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "TemporaryAsset_deletedAt_idx" ON public."TemporaryAsset" USING btree ("deletedAt");


--
-- Name: TemporaryAsset_storageKey_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "TemporaryAsset_storageKey_key" ON public."TemporaryAsset" USING btree ("storageKey");


--
-- Name: UserSession_userId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "UserSession_userId_idx" ON public."UserSession" USING btree ("userId");


--
-- Name: User_creatorId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "User_creatorId_idx" ON public."User" USING btree ("creatorId");


--
-- Name: User_email_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "User_email_key" ON public."User" USING btree (email);


--
-- Name: User_financialAccessStatus_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "User_financialAccessStatus_idx" ON public."User" USING btree ("financialAccessStatus");


--
-- Name: User_institutionId_branchId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "User_institutionId_branchId_idx" ON public."User" USING btree ("institutionId", "branchId");


--
-- Name: User_institutionId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "User_institutionId_idx" ON public."User" USING btree ("institutionId");


--
-- Name: User_responsibleTeacherId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "User_responsibleTeacherId_idx" ON public."User" USING btree ("responsibleTeacherId");


--
-- Name: VideoProgress_studentId_lessonId_key; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE UNIQUE INDEX "VideoProgress_studentId_lessonId_key" ON public."VideoProgress" USING btree ("studentId", "lessonId");


--
-- Name: VideoUpload_createdAt_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "VideoUpload_createdAt_idx" ON public."VideoUpload" USING btree ("createdAt");


--
-- Name: VideoUpload_userId_idx; Type: INDEX; Schema: public; Owner: ox_p112_user
--

CREATE INDEX "VideoUpload_userId_idx" ON public."VideoUpload" USING btree ("userId");


--
-- Name: AssessmentAttempt AssessmentAttempt_assessmentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."AssessmentAttempt"
    ADD CONSTRAINT "AssessmentAttempt_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES public."Assessment"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: AssessmentAttempt AssessmentAttempt_studentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."AssessmentAttempt"
    ADD CONSTRAINT "AssessmentAttempt_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Assessment Assessment_courseId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Assessment"
    ADD CONSTRAINT "Assessment_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES public."Course"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Assessment Assessment_lessonId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Assessment"
    ADD CONSTRAINT "Assessment_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES public."Lesson"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Assessment Assessment_teacherId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Assessment"
    ADD CONSTRAINT "Assessment_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Attendance Attendance_studentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Attendance"
    ADD CONSTRAINT "Attendance_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: BankAccount BankAccount_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."BankAccount"
    ADD CONSTRAINT "BankAccount_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: BankAccount BankAccount_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."BankAccount"
    ADD CONSTRAINT "BankAccount_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: BankTransaction BankTransaction_bankAccountId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."BankTransaction"
    ADD CONSTRAINT "BankTransaction_bankAccountId_fkey" FOREIGN KEY ("bankAccountId") REFERENCES public."BankAccount"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: BankTransaction BankTransaction_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."BankTransaction"
    ADD CONSTRAINT "BankTransaction_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: BranchSequentialReceipt BranchSequentialReceipt_accountantId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."BranchSequentialReceipt"
    ADD CONSTRAINT "BranchSequentialReceipt_accountantId_fkey" FOREIGN KEY ("accountantId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: BranchSequentialReceipt BranchSequentialReceipt_paymentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."BranchSequentialReceipt"
    ADD CONSTRAINT "BranchSequentialReceipt_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES public."SubscriptionPayment"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: BranchSequentialReceipt BranchSequentialReceipt_studentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."BranchSequentialReceipt"
    ADD CONSTRAINT "BranchSequentialReceipt_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: BranchSequentialReceipt BranchSequentialReceipt_teacherId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."BranchSequentialReceipt"
    ADD CONSTRAINT "BranchSequentialReceipt_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Branch Branch_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Branch"
    ADD CONSTRAINT "Branch_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: CashboxReconciliation CashboxReconciliation_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."CashboxReconciliation"
    ADD CONSTRAINT "CashboxReconciliation_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: CashboxReconciliation CashboxReconciliation_cashboxId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."CashboxReconciliation"
    ADD CONSTRAINT "CashboxReconciliation_cashboxId_fkey" FOREIGN KEY ("cashboxId") REFERENCES public."Cashbox"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: CashboxReconciliation CashboxReconciliation_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."CashboxReconciliation"
    ADD CONSTRAINT "CashboxReconciliation_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: CashboxReconciliation CashboxReconciliation_reconciledByUserId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."CashboxReconciliation"
    ADD CONSTRAINT "CashboxReconciliation_reconciledByUserId_fkey" FOREIGN KEY ("reconciledByUserId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: CashboxTransaction CashboxTransaction_actorUserId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."CashboxTransaction"
    ADD CONSTRAINT "CashboxTransaction_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: CashboxTransaction CashboxTransaction_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."CashboxTransaction"
    ADD CONSTRAINT "CashboxTransaction_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: CashboxTransaction CashboxTransaction_cashboxId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."CashboxTransaction"
    ADD CONSTRAINT "CashboxTransaction_cashboxId_fkey" FOREIGN KEY ("cashboxId") REFERENCES public."Cashbox"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: CashboxTransaction CashboxTransaction_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."CashboxTransaction"
    ADD CONSTRAINT "CashboxTransaction_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Cashbox Cashbox_assignedCashierId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Cashbox"
    ADD CONSTRAINT "Cashbox_assignedCashierId_fkey" FOREIGN KEY ("assignedCashierId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Cashbox Cashbox_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Cashbox"
    ADD CONSTRAINT "Cashbox_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Cashbox Cashbox_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Cashbox"
    ADD CONSTRAINT "Cashbox_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: CenterGroup CenterGroup_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."CenterGroup"
    ADD CONSTRAINT "CenterGroup_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: CenterGroup CenterGroup_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."CenterGroup"
    ADD CONSTRAINT "CenterGroup_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: ChatMessage ChatMessage_sessionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."ChatMessage"
    ADD CONSTRAINT "ChatMessage_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES public."ChatSession"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: ChatSession ChatSession_userId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."ChatSession"
    ADD CONSTRAINT "ChatSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: CollectionAllocation CollectionAllocation_agreementId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."CollectionAllocation"
    ADD CONSTRAINT "CollectionAllocation_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES public."StudentFinancialAgreement"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: CollectionAllocation CollectionAllocation_allocatedByUserId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."CollectionAllocation"
    ADD CONSTRAINT "CollectionAllocation_allocatedByUserId_fkey" FOREIGN KEY ("allocatedByUserId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: CollectionAllocation CollectionAllocation_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."CollectionAllocation"
    ADD CONSTRAINT "CollectionAllocation_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: CollectionAllocation CollectionAllocation_collectionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."CollectionAllocation"
    ADD CONSTRAINT "CollectionAllocation_collectionId_fkey" FOREIGN KEY ("collectionId") REFERENCES public."Collection"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: CollectionAllocation CollectionAllocation_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."CollectionAllocation"
    ADD CONSTRAINT "CollectionAllocation_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: CollectionAllocation CollectionAllocation_obligationId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."CollectionAllocation"
    ADD CONSTRAINT "CollectionAllocation_obligationId_fkey" FOREIGN KEY ("obligationId") REFERENCES public."StudentObligation"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: CollectionAllocation CollectionAllocation_studentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."CollectionAllocation"
    ADD CONSTRAINT "CollectionAllocation_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: CollectionTender CollectionTender_cashboxId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."CollectionTender"
    ADD CONSTRAINT "CollectionTender_cashboxId_fkey" FOREIGN KEY ("cashboxId") REFERENCES public."Cashbox"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: CollectionTender CollectionTender_collectionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."CollectionTender"
    ADD CONSTRAINT "CollectionTender_collectionId_fkey" FOREIGN KEY ("collectionId") REFERENCES public."Collection"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Collection Collection_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Collection"
    ADD CONSTRAINT "Collection_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Collection Collection_cashboxId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Collection"
    ADD CONSTRAINT "Collection_cashboxId_fkey" FOREIGN KEY ("cashboxId") REFERENCES public."Cashbox"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Collection Collection_cashierUserId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Collection"
    ADD CONSTRAINT "Collection_cashierUserId_fkey" FOREIGN KEY ("cashierUserId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Collection Collection_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Collection"
    ADD CONSTRAINT "Collection_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Collection Collection_obligationId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Collection"
    ADD CONSTRAINT "Collection_obligationId_fkey" FOREIGN KEY ("obligationId") REFERENCES public."StudentObligation"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: Collection Collection_payerUserId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Collection"
    ADD CONSTRAINT "Collection_payerUserId_fkey" FOREIGN KEY ("payerUserId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: Collection Collection_studentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Collection"
    ADD CONSTRAINT "Collection_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: CourseEnrollment CourseEnrollment_courseId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."CourseEnrollment"
    ADD CONSTRAINT "CourseEnrollment_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES public."Course"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: CourseEnrollment CourseEnrollment_studentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."CourseEnrollment"
    ADD CONSTRAINT "CourseEnrollment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Course Course_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Course"
    ADD CONSTRAINT "Course_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: Course Course_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Course"
    ADD CONSTRAINT "Course_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: Course Course_teacherId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Course"
    ADD CONSTRAINT "Course_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: ExamAttempt ExamAttempt_examId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."ExamAttempt"
    ADD CONSTRAINT "ExamAttempt_examId_fkey" FOREIGN KEY ("examId") REFERENCES public."Exam"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: ExamAttempt ExamAttempt_studentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."ExamAttempt"
    ADD CONSTRAINT "ExamAttempt_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: ExamViolation ExamViolation_attemptId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."ExamViolation"
    ADD CONSTRAINT "ExamViolation_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES public."ExamAttempt"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Exam Exam_courseId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Exam"
    ADD CONSTRAINT "Exam_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES public."Course"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: ExpenseVoucher ExpenseVoucher_approvedById_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."ExpenseVoucher"
    ADD CONSTRAINT "ExpenseVoucher_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: ExpenseVoucher ExpenseVoucher_bankAccountId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."ExpenseVoucher"
    ADD CONSTRAINT "ExpenseVoucher_bankAccountId_fkey" FOREIGN KEY ("bankAccountId") REFERENCES public."BankAccount"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: ExpenseVoucher ExpenseVoucher_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."ExpenseVoucher"
    ADD CONSTRAINT "ExpenseVoucher_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: ExpenseVoucher ExpenseVoucher_cashboxId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."ExpenseVoucher"
    ADD CONSTRAINT "ExpenseVoucher_cashboxId_fkey" FOREIGN KEY ("cashboxId") REFERENCES public."Cashbox"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: ExpenseVoucher ExpenseVoucher_disbursedById_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."ExpenseVoucher"
    ADD CONSTRAINT "ExpenseVoucher_disbursedById_fkey" FOREIGN KEY ("disbursedById") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: ExpenseVoucher ExpenseVoucher_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."ExpenseVoucher"
    ADD CONSTRAINT "ExpenseVoucher_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: ExpenseVoucher ExpenseVoucher_preparedById_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."ExpenseVoucher"
    ADD CONSTRAINT "ExpenseVoucher_preparedById_fkey" FOREIGN KEY ("preparedById") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: ExternalExamAttempt ExternalExamAttempt_assessmentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."ExternalExamAttempt"
    ADD CONSTRAINT "ExternalExamAttempt_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES public."Assessment"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: FinancialAdjustment FinancialAdjustment_accountId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."FinancialAdjustment"
    ADD CONSTRAINT "FinancialAdjustment_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES public."StudentFinancialAccount"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: FinancialAdjustment FinancialAdjustment_agreementId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."FinancialAdjustment"
    ADD CONSTRAINT "FinancialAdjustment_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES public."StudentFinancialAgreement"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: FinancialAdjustment FinancialAdjustment_approvedById_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."FinancialAdjustment"
    ADD CONSTRAINT "FinancialAdjustment_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: FinancialAdjustment FinancialAdjustment_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."FinancialAdjustment"
    ADD CONSTRAINT "FinancialAdjustment_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: FinancialAdjustment FinancialAdjustment_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."FinancialAdjustment"
    ADD CONSTRAINT "FinancialAdjustment_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: FinancialAdjustment FinancialAdjustment_preparedById_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."FinancialAdjustment"
    ADD CONSTRAINT "FinancialAdjustment_preparedById_fkey" FOREIGN KEY ("preparedById") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: FinancialAdjustment FinancialAdjustment_studentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."FinancialAdjustment"
    ADD CONSTRAINT "FinancialAdjustment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: FinancialAuditEvent FinancialAuditEvent_actorUserId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."FinancialAuditEvent"
    ADD CONSTRAINT "FinancialAuditEvent_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: FinancialAuditEvent FinancialAuditEvent_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."FinancialAuditEvent"
    ADD CONSTRAINT "FinancialAuditEvent_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: FinancialIdempotencyRecord FinancialIdempotencyRecord_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."FinancialIdempotencyRecord"
    ADD CONSTRAINT "FinancialIdempotencyRecord_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: FinancialRestrictionHistory FinancialRestrictionHistory_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."FinancialRestrictionHistory"
    ADD CONSTRAINT "FinancialRestrictionHistory_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: FinancialRestrictionHistory FinancialRestrictionHistory_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."FinancialRestrictionHistory"
    ADD CONSTRAINT "FinancialRestrictionHistory_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: FinancialRestrictionHistory FinancialRestrictionHistory_obligationId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."FinancialRestrictionHistory"
    ADD CONSTRAINT "FinancialRestrictionHistory_obligationId_fkey" FOREIGN KEY ("obligationId") REFERENCES public."StudentObligation"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: FinancialRestrictionHistory FinancialRestrictionHistory_studentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."FinancialRestrictionHistory"
    ADD CONSTRAINT "FinancialRestrictionHistory_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: GroupPricingAgreement GroupPricingAgreement_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."GroupPricingAgreement"
    ADD CONSTRAINT "GroupPricingAgreement_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: GroupPricingAgreement GroupPricingAgreement_centerGroupId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."GroupPricingAgreement"
    ADD CONSTRAINT "GroupPricingAgreement_centerGroupId_fkey" FOREIGN KEY ("centerGroupId") REFERENCES public."CenterGroup"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: GroupPricingAgreement GroupPricingAgreement_courseId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."GroupPricingAgreement"
    ADD CONSTRAINT "GroupPricingAgreement_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES public."Course"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: GroupPricingAgreement GroupPricingAgreement_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."GroupPricingAgreement"
    ADD CONSTRAINT "GroupPricingAgreement_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Homework Homework_courseId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Homework"
    ADD CONSTRAINT "Homework_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES public."Course"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Homework Homework_lessonId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Homework"
    ADD CONSTRAINT "Homework_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES public."Lesson"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Institution Institution_primaryManagerId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Institution"
    ADD CONSTRAINT "Institution_primaryManagerId_fkey" FOREIGN KEY ("primaryManagerId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: LessonDeliveryEvidence LessonDeliveryEvidence_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."LessonDeliveryEvidence"
    ADD CONSTRAINT "LessonDeliveryEvidence_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: LessonDeliveryEvidence LessonDeliveryEvidence_centerGroupId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."LessonDeliveryEvidence"
    ADD CONSTRAINT "LessonDeliveryEvidence_centerGroupId_fkey" FOREIGN KEY ("centerGroupId") REFERENCES public."CenterGroup"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: LessonDeliveryEvidence LessonDeliveryEvidence_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."LessonDeliveryEvidence"
    ADD CONSTRAINT "LessonDeliveryEvidence_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: LessonDeliveryEvidence LessonDeliveryEvidence_lessonId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."LessonDeliveryEvidence"
    ADD CONSTRAINT "LessonDeliveryEvidence_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES public."Lesson"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: LessonDeliveryEvidence LessonDeliveryEvidence_supervisorUserId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."LessonDeliveryEvidence"
    ADD CONSTRAINT "LessonDeliveryEvidence_supervisorUserId_fkey" FOREIGN KEY ("supervisorUserId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: LessonDeliveryEvidence LessonDeliveryEvidence_teacherUserId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."LessonDeliveryEvidence"
    ADD CONSTRAINT "LessonDeliveryEvidence_teacherUserId_fkey" FOREIGN KEY ("teacherUserId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: LessonQuiz LessonQuiz_lessonId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."LessonQuiz"
    ADD CONSTRAINT "LessonQuiz_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES public."Lesson"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Lesson Lesson_activeMediaId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Lesson"
    ADD CONSTRAINT "Lesson_activeMediaId_fkey" FOREIGN KEY ("activeMediaId") REFERENCES public."ProcessedMedia"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: Lesson Lesson_courseId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Lesson"
    ADD CONSTRAINT "Lesson_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES public."Course"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: MonthlyFeePolicyAudit MonthlyFeePolicyAudit_changedById_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."MonthlyFeePolicyAudit"
    ADD CONSTRAINT "MonthlyFeePolicyAudit_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: MonthlyFeePolicyAudit MonthlyFeePolicyAudit_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."MonthlyFeePolicyAudit"
    ADD CONSTRAINT "MonthlyFeePolicyAudit_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: MonthlyFeePolicy MonthlyFeePolicy_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."MonthlyFeePolicy"
    ADD CONSTRAINT "MonthlyFeePolicy_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: MonthlyFeePolicy MonthlyFeePolicy_configuredById_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."MonthlyFeePolicy"
    ADD CONSTRAINT "MonthlyFeePolicy_configuredById_fkey" FOREIGN KEY ("configuredById") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: MonthlyFeePolicy MonthlyFeePolicy_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."MonthlyFeePolicy"
    ADD CONSTRAINT "MonthlyFeePolicy_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Notification Notification_userId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Notification"
    ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Payment Payment_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Payment"
    ADD CONSTRAINT "Payment_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: Payment Payment_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Payment"
    ADD CONSTRAINT "Payment_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Payment Payment_userId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Payment"
    ADD CONSTRAINT "Payment_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: PrimaryManagerInvitation PrimaryManagerInvitation_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."PrimaryManagerInvitation"
    ADD CONSTRAINT "PrimaryManagerInvitation_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: ProcessedMedia ProcessedMedia_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."ProcessedMedia"
    ADD CONSTRAINT "ProcessedMedia_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: ProcessedMedia ProcessedMedia_lessonId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."ProcessedMedia"
    ADD CONSTRAINT "ProcessedMedia_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES public."Lesson"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: QuestionBank QuestionBank_creatorId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."QuestionBank"
    ADD CONSTRAINT "QuestionBank_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: QuestionBank QuestionBank_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."QuestionBank"
    ADD CONSTRAINT "QuestionBank_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: RevenueRecognitionEntry RevenueRecognitionEntry_agreementId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."RevenueRecognitionEntry"
    ADD CONSTRAINT "RevenueRecognitionEntry_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES public."StudentFinancialAgreement"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: RevenueRecognitionEntry RevenueRecognitionEntry_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."RevenueRecognitionEntry"
    ADD CONSTRAINT "RevenueRecognitionEntry_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: RevenueRecognitionEntry RevenueRecognitionEntry_evidenceId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."RevenueRecognitionEntry"
    ADD CONSTRAINT "RevenueRecognitionEntry_evidenceId_fkey" FOREIGN KEY ("evidenceId") REFERENCES public."LessonDeliveryEvidence"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: RevenueRecognitionEntry RevenueRecognitionEntry_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."RevenueRecognitionEntry"
    ADD CONSTRAINT "RevenueRecognitionEntry_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: RevenueRecognitionEntry RevenueRecognitionEntry_studentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."RevenueRecognitionEntry"
    ADD CONSTRAINT "RevenueRecognitionEntry_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: SavedMathSolution SavedMathSolution_studentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."SavedMathSolution"
    ADD CONSTRAINT "SavedMathSolution_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: StudentAuditLog StudentAuditLog_studentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."StudentAuditLog"
    ADD CONSTRAINT "StudentAuditLog_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: StudentFinancialAccount StudentFinancialAccount_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."StudentFinancialAccount"
    ADD CONSTRAINT "StudentFinancialAccount_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: StudentFinancialAccount StudentFinancialAccount_studentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."StudentFinancialAccount"
    ADD CONSTRAINT "StudentFinancialAccount_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: StudentFinancialAgreement StudentFinancialAgreement_accountId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."StudentFinancialAgreement"
    ADD CONSTRAINT "StudentFinancialAgreement_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES public."StudentFinancialAccount"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: StudentFinancialAgreement StudentFinancialAgreement_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."StudentFinancialAgreement"
    ADD CONSTRAINT "StudentFinancialAgreement_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: StudentFinancialAgreement StudentFinancialAgreement_centerGroupId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."StudentFinancialAgreement"
    ADD CONSTRAINT "StudentFinancialAgreement_centerGroupId_fkey" FOREIGN KEY ("centerGroupId") REFERENCES public."CenterGroup"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: StudentFinancialAgreement StudentFinancialAgreement_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."StudentFinancialAgreement"
    ADD CONSTRAINT "StudentFinancialAgreement_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: StudentFinancialAgreement StudentFinancialAgreement_studentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."StudentFinancialAgreement"
    ADD CONSTRAINT "StudentFinancialAgreement_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: StudentMonthlySubscription StudentMonthlySubscription_studentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."StudentMonthlySubscription"
    ADD CONSTRAINT "StudentMonthlySubscription_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: StudentMonthlySubscription StudentMonthlySubscription_teacherId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."StudentMonthlySubscription"
    ADD CONSTRAINT "StudentMonthlySubscription_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: StudentObligation StudentObligation_agreementId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."StudentObligation"
    ADD CONSTRAINT "StudentObligation_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES public."StudentFinancialAgreement"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: StudentObligation StudentObligation_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."StudentObligation"
    ADD CONSTRAINT "StudentObligation_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: StudentObligation StudentObligation_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."StudentObligation"
    ADD CONSTRAINT "StudentObligation_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: StudentObligation StudentObligation_studentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."StudentObligation"
    ADD CONSTRAINT "StudentObligation_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: StudentRiskHistory StudentRiskHistory_studentId_lessonId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."StudentRiskHistory"
    ADD CONSTRAINT "StudentRiskHistory_studentId_lessonId_fkey" FOREIGN KEY ("studentId", "lessonId") REFERENCES public."VideoProgress"("studentId", "lessonId") ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: StudentTeacher StudentTeacher_studentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."StudentTeacher"
    ADD CONSTRAINT "StudentTeacher_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: StudentTeacher StudentTeacher_teacherId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."StudentTeacher"
    ADD CONSTRAINT "StudentTeacher_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: Submission Submission_homeworkId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Submission"
    ADD CONSTRAINT "Submission_homeworkId_fkey" FOREIGN KEY ("homeworkId") REFERENCES public."Homework"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: Submission Submission_studentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."Submission"
    ADD CONSTRAINT "Submission_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: SubscriptionPaymentItem SubscriptionPaymentItem_paymentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."SubscriptionPaymentItem"
    ADD CONSTRAINT "SubscriptionPaymentItem_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES public."SubscriptionPayment"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: SubscriptionPaymentItem SubscriptionPaymentItem_subscriptionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."SubscriptionPaymentItem"
    ADD CONSTRAINT "SubscriptionPaymentItem_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES public."StudentMonthlySubscription"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: SubscriptionPayment SubscriptionPayment_accountantId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."SubscriptionPayment"
    ADD CONSTRAINT "SubscriptionPayment_accountantId_fkey" FOREIGN KEY ("accountantId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: SubscriptionPayment SubscriptionPayment_studentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."SubscriptionPayment"
    ADD CONSTRAINT "SubscriptionPayment_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: TeacherGradePricing TeacherGradePricing_teacherId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."TeacherGradePricing"
    ADD CONSTRAINT "TeacherGradePricing_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: TeacherSettlement TeacherSettlement_approvedById_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."TeacherSettlement"
    ADD CONSTRAINT "TeacherSettlement_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: TeacherSettlement TeacherSettlement_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."TeacherSettlement"
    ADD CONSTRAINT "TeacherSettlement_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: TeacherSettlement TeacherSettlement_preparedById_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."TeacherSettlement"
    ADD CONSTRAINT "TeacherSettlement_preparedById_fkey" FOREIGN KEY ("preparedById") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: TeacherSettlement TeacherSettlement_teacherUserId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."TeacherSettlement"
    ADD CONSTRAINT "TeacherSettlement_teacherUserId_fkey" FOREIGN KEY ("teacherUserId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: TeacherSubscriptionSetting TeacherSubscriptionSetting_teacherId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."TeacherSubscriptionSetting"
    ADD CONSTRAINT "TeacherSubscriptionSetting_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: TeacherTransferHistory TeacherTransferHistory_fromTeacherId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."TeacherTransferHistory"
    ADD CONSTRAINT "TeacherTransferHistory_fromTeacherId_fkey" FOREIGN KEY ("fromTeacherId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: TeacherTransferHistory TeacherTransferHistory_studentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."TeacherTransferHistory"
    ADD CONSTRAINT "TeacherTransferHistory_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: TeacherTransferHistory TeacherTransferHistory_toTeacherId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."TeacherTransferHistory"
    ADD CONSTRAINT "TeacherTransferHistory_toTeacherId_fkey" FOREIGN KEY ("toTeacherId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE RESTRICT;


--
-- Name: TemporaryAsset TemporaryAsset_assessmentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."TemporaryAsset"
    ADD CONSTRAINT "TemporaryAsset_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES public."Assessment"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: UserSession UserSession_userId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."UserSession"
    ADD CONSTRAINT "UserSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: User User_branchId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."User"
    ADD CONSTRAINT "User_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES public."Branch"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: User User_centerGroupId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."User"
    ADD CONSTRAINT "User_centerGroupId_fkey" FOREIGN KEY ("centerGroupId") REFERENCES public."CenterGroup"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: User User_creatorId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."User"
    ADD CONSTRAINT "User_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: User User_institutionId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."User"
    ADD CONSTRAINT "User_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES public."Institution"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: User User_parentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."User"
    ADD CONSTRAINT "User_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: User User_responsibleTeacherId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."User"
    ADD CONSTRAINT "User_responsibleTeacherId_fkey" FOREIGN KEY ("responsibleTeacherId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE SET NULL;


--
-- Name: VideoProgress VideoProgress_lessonId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."VideoProgress"
    ADD CONSTRAINT "VideoProgress_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES public."Lesson"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: VideoProgress VideoProgress_studentId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."VideoProgress"
    ADD CONSTRAINT "VideoProgress_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- Name: VideoUpload VideoUpload_userId_fkey; Type: FK CONSTRAINT; Schema: public; Owner: ox_p112_user
--

ALTER TABLE ONLY public."VideoUpload"
    ADD CONSTRAINT "VideoUpload_userId_fkey" FOREIGN KEY ("userId") REFERENCES public."User"(id) ON UPDATE CASCADE ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict hlfbh8d0ClsdYzzDc2Vw70VowC7gXW8e7rxmf2rL4YqWgfMKIbCgdpZA9tLNFvZ

