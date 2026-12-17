import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Video, FileText, Lock, Calendar, AlertCircle, ArrowRight, ClipboardCheck } from 'lucide-react';
import { brdEducationService, sanitizeSafeUrl } from '../../services/brdEducation.service';
import { useAuth } from '../../contexts/AuthContext';

function toEmbedUrl(url?: string | null): string | null {
  if (!url) return null;
  const ytMatch = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/))([A-Za-z0-9_-]{6,})/);
  if (ytMatch) return `https://www.youtube.com/embed/${ytMatch[1]}`;
  const gdMatch = url.match(/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/);
  if (gdMatch) return `https://drive.google.com/file/d/${gdMatch[1]}/preview`;
  return null;
}

export default function BrdUnifiedLecturePage() {
  const { lessonId } = useParams<{ lessonId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [lesson, setLesson] = useState<any | null>(null);
  const [lockState, setLockState] = useState<{ code: string; message: string; prerequisiteScore?: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!lessonId) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    setLockState(null);
    setLesson(null);

    brdEducationService
      .getLessonDetails(lessonId)
      .then((res) => {
        if (!cancelled) setLesson(res.data);
      })
      .catch((err: any) => {
        if (cancelled) return;
        const data = err?.response?.data;
        if (err?.response?.status === 403 && data?.code === 'PREREQUISITE_EXAM_REQUIRED') {
          setLockState({
            code: 'PREREQUISITE_EXAM_REQUIRED',
            message: 'يجب اجتياز الامتحان الشرطي المحدد قبل فتح محتوى هذه المحاضرة.',
            prerequisiteScore: data?.lesson?.prerequisitePassingScore,
          });
        } else if (err?.response?.status === 403 && data?.code === 'LESSON_HIDDEN') {
          setLockState({
            code: 'LESSON_HIDDEN',
            message: 'هذه المحاضرة غير منشورة حالياً.',
          });
        } else {
          setError(data?.message || 'تعذر تحميل بيانات المحاضرة.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [lessonId]);

  const examsPath = user?.role === 'CENTER_STUDENT' ? '/student/center/exams' : '/student/online/exams';

  if (loading) {
    return <div className="p-8 text-center text-slate-500" dir="rtl">جاري تحميل المحاضرة...</div>;
  }

  if (lockState) {
    return (
      <div className="p-6 max-w-2xl mx-auto" dir="rtl">
        <div
          data-testid={`lecture-lock-${lockState.code}`}
          className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl p-6 text-center space-y-4"
        >
          <Lock className="w-10 h-10 text-amber-600 mx-auto" />
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">المحتوى مقفل حالياً</h1>
          <p className="text-sm text-slate-700 dark:text-slate-300">{lockState.message}</p>
          {lockState.prerequisiteScore !== undefined && (
            <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
              درجة النجاح المطلوبة: {lockState.prerequisiteScore}
            </p>
          )}
          <div className="flex justify-center gap-3">
            {lockState.code === 'PREREQUISITE_EXAM_REQUIRED' && (
              <button
                type="button"
                onClick={() => navigate(examsPath)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#9e1b1b] text-white text-sm font-semibold"
              >
                <ClipboardCheck className="w-4 h-4" />
                الذهاب إلى الامتحانات
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 text-sm"
            >
              <ArrowRight className="w-4 h-4" />
              العودة
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (error || !lesson) {
    return (
      <div className="p-6 max-w-2xl mx-auto" dir="rtl">
        <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 flex items-center gap-2 text-sm">
          <AlertCircle className="w-5 h-5" />
          <span>{error || 'المحاضرة غير موجودة.'}</span>
        </div>
      </div>
    );
  }

  // FR-05: Scheduled announcement — title only, player hidden, ZERO protected URLs
  if (lesson.accessState === 'SCHEDULED') {
    return (
      <div className="p-6 max-w-2xl mx-auto" dir="rtl">
        <div
          data-testid="lecture-scheduled-banner"
          className="bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-xl p-6 text-center space-y-3"
        >
          <Calendar className="w-10 h-10 text-blue-600 mx-auto" />
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">{lesson.title}</h1>
          <p className="text-sm text-slate-700 dark:text-slate-300">
            هذه المحاضرة مجدولة للنشر التلقائي بتوقيت القاهرة (Africa/Cairo):
          </p>
          <div className="inline-block px-3 py-1 rounded-lg bg-white dark:bg-slate-900 border font-mono text-sm">
            {lesson.cairoScheduledTime || lesson.scheduledPublishAt}
          </div>
          <p className="text-xs text-slate-500">
            سيظهر مشغل الفيديو وملف الواجب تلقائياً فور حلول الموعد المحدد بتوقيت الخادم.
          </p>
        </div>
      </div>
    );
  }

  // FR-02: Unified Lecture Entity — 1. Explanation Video, 2. Homework-Solution Video, 3. Homework PDF
  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto space-y-6" dir="rtl" data-testid="unified-lecture-page">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{lesson.title}</h1>
        <p className="text-xs text-slate-500 mt-1">صفحة المحاضرة الموحدة — فيديو الشرح، فيديو حل الواجب، وملف الواجب PDF</p>
      </div>

      {/* Section 1: Explanation Video */}
      <section className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <h2 className="font-bold text-base flex items-center gap-2">
          <Video className="w-5 h-5 text-[#9e1b1b]" />
          1. فيديو الشرح
        </h2>
        {lesson.videoUrl ? (
          toEmbedUrl(lesson.videoUrl) ? (
            <iframe
              title="فيديو الشرح"
              src={toEmbedUrl(lesson.videoUrl)!}
              className="w-full h-72 sm:h-96 rounded-lg border"
              allowFullScreen
            />
          ) : sanitizeSafeUrl(lesson.videoUrl) ? (
            <a
              href={sanitizeSafeUrl(lesson.videoUrl)!}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-[#9e1b1b] underline break-all"
            >
              مشاهدة فيديو الشرح
            </a>
          ) : (
            <p className="text-sm text-amber-700">تم حجب رابط فيديو الشرح لعدم مطابقته لمعايير الأمان.</p>
          )
        ) : (
          <p className="text-sm text-slate-500">لا يوجد فيديو شرح مضاف لهذه المحاضرة.</p>
        )}
      </section>

      {/* Section 2: Homework-Solution Video */}
      <section className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <h2 className="font-bold text-base flex items-center gap-2">
          <Video className="w-5 h-5 text-indigo-600" />
          2. فيديو حل الواجب
        </h2>
        {lesson.homeworkVideoUrl ? (
          toEmbedUrl(lesson.homeworkVideoUrl) ? (
            <iframe
              title="فيديو حل الواجب"
              src={toEmbedUrl(lesson.homeworkVideoUrl)!}
              className="w-full h-72 sm:h-96 rounded-lg border"
              allowFullScreen
            />
          ) : sanitizeSafeUrl(lesson.homeworkVideoUrl) ? (
            <a
              href={sanitizeSafeUrl(lesson.homeworkVideoUrl)!}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-indigo-600 underline break-all"
            >
              مشاهدة فيديو حل الواجب
            </a>
          ) : (
            <p className="text-sm text-amber-700">تم حجب رابط فيديو حل الواجب لعدم مطابقته لمعايير الأمان.</p>
          )
        ) : (
          <p className="text-sm text-slate-500">لا يوجد فيديو حل واجب مضاف لهذه المحاضرة.</p>
        )}
      </section>

      {/* Section 3: Homework PDF */}
      <section className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <h2 className="font-bold text-base flex items-center gap-2">
          <FileText className="w-5 h-5 text-emerald-600" />
          3. ملف الواجب (PDF)
        </h2>
        {lesson.pdfUrl ? (
          sanitizeSafeUrl(lesson.pdfUrl) ? (
            <a
              href={sanitizeSafeUrl(lesson.pdfUrl)!}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="homework-pdf-link"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold"
            >
              <FileText className="w-4 h-4" />
              تحميل / عرض ملف الواجب PDF
            </a>
          ) : (
            <p className="text-sm text-amber-700">تم حجب رابط ملف الواجب لعدم مطابقته لمعايير الأمان.</p>
          )
        ) : (
          <p className="text-sm text-slate-500">لا يوجد ملف PDF مضاف لهذه المحاضرة.</p>
        )}
      </section>
    </div>
  );
}
