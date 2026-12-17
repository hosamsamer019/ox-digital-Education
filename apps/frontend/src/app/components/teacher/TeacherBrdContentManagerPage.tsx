import { useEffect, useState, useCallback } from 'react';
import {
  ArrowUp, ArrowDown, Save, Eye, EyeOff, Calendar, ShieldCheck,
  Video, FileText, RefreshCw, AlertCircle, CheckCircle2, Play, X, Filter
} from 'lucide-react';
import {
  brdEducationService,
  BrdVideoLibraryCourse,
  BrdVideoLibraryLesson,
  sanitizeSafeUrl,
  utcIsoToCairoDatetimeLocal,
  cairoDatetimeLocalToUtcIso,
} from '../../services/brdEducation.service';

function toEmbedUrl(url?: string | null): string | null {
  if (!url) return null;
  const ytMatch = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/))([A-Za-z0-9_-]{6,})/);
  if (ytMatch) return `https://www.youtube.com/embed/${ytMatch[1]}`;
  const gdMatch = url.match(/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/);
  if (gdMatch) return `https://drive.google.com/file/d/${gdMatch[1]}/preview`;
  return null;
}

export default function TeacherBrdContentManagerPage() {
  const [courses, setCourses] = useState<BrdVideoLibraryCourse[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('ALL');
  const [assessments, setAssessments] = useState<Array<{ id: string; title: string; courseId?: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [savingOrder, setSavingOrder] = useState(false);
  const [orderDirty, setOrderDirty] = useState(false);
  const [savingLessonOrderCourseId, setSavingLessonOrderCourseId] = useState<string | null>(null);
  const [dirtyLessonOrderCourseIds, setDirtyLessonOrderCourseIds] = useState<Record<string, boolean>>({});
  const [togglingLessonId, setTogglingLessonId] = useState<string | null>(null);

  // Editing lesson state
  const [editingLesson, setEditingLesson] = useState<(BrdVideoLibraryLesson & { courseId?: string }) | null>(null);
  const [editForm, setEditForm] = useState({
    title: '',
    videoUrl: '',
    homeworkVideoUrl: '',
    pdfUrl: '',
    scheduledPublishAt: '',
    prerequisiteAssessmentId: '',
    prerequisitePassingScore: '',
  });
  const [savingLesson, setSavingLesson] = useState(false);

  // Preview modal state (FR-06)
  const [previewData, setPreviewData] = useState<any | null>(null);
  const [previewError, setPreviewError] = useState('');

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const [libRes, asmtRes] = await Promise.all([
        brdEducationService.getVideoLibrary(),
        brdEducationService.getAssessments().catch(() => ({ data: { data: [] } })),
      ]);
      const loadedCourses = libRes.data?.courses || [];
      setCourses(loadedCourses);
      setOrderDirty(false);
      setDirtyLessonOrderCourseIds({});
      const rawAsmts = asmtRes.data?.data || asmtRes.data || [];
      setAssessments(Array.isArray(rawAsmts) ? rawAsmts : []);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'تعذر تحميل مكتبة المحتوى والدورات.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // FR-01: Move course up/down
  const moveCourse = (index: number, delta: number) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= courses.length) return;
    const copy = [...courses];
    const [moved] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, moved);
    setCourses(copy.map((c, idx) => ({ ...c, order: idx + 1 })));
    setOrderDirty(true);
  };

  const handleSaveCourseOrder = async () => {
    setSavingOrder(true);
    setError('');
    setFeedback('');
    try {
      await brdEducationService.reorderCourses(
        courses.map((c, idx) => ({ id: c.id, order: idx + 1 }))
      );
      setOrderDirty(false);
      setFeedback('تم حفظ ترتيب الدورات بنجاح.');
      await loadData();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'فشل حفظ ترتيب الدورات.');
    } finally {
      setSavingOrder(false);
    }
  };

  // FR-01: Move lesson within course
  const moveLesson = (courseId: string, lessonIdx: number, delta: number) => {
    setCourses((prev) =>
      prev.map((c) => {
        if (c.id !== courseId) return c;
        const nextIdx = lessonIdx + delta;
        if (nextIdx < 0 || nextIdx >= c.lessons.length) return c;
        const copy = [...c.lessons];
        const [moved] = copy.splice(lessonIdx, 1);
        copy.splice(nextIdx, 0, moved);
        return { ...c, lessons: copy.map((l, idx) => ({ ...l, order: idx + 1 })) };
      })
    );
    setDirtyLessonOrderCourseIds((prev) => ({ ...prev, [courseId]: true }));
  };

  const handleSaveLessonOrder = async (course: BrdVideoLibraryCourse) => {
    setSavingLessonOrderCourseId(course.id);
    setError('');
    setFeedback('');
    try {
      await brdEducationService.reorderLessons(
        course.id,
        course.lessons.map((l, idx) => ({ id: l.id, order: idx + 1 }))
      );
      setDirtyLessonOrderCourseIds((prev) => ({ ...prev, [course.id]: false }));
      setFeedback(`تم حفظ ترتيب محاضرات "${course.title}" بنجاح.`);
      await loadData(true);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'فشل حفظ ترتيب المحاضرات.');
    } finally {
      setSavingLessonOrderCourseId(null);
    }
  };

  // FR-04: Manual Publish/Hide toggle
  const handleTogglePublish = async (lesson: BrdVideoLibraryLesson) => {
    if (togglingLessonId === lesson.id) return;
    setTogglingLessonId(lesson.id);
    setError('');
    setFeedback('');
    try {
      const nextVal = !lesson.isPublished;
      const res = await brdEducationService.toggleLessonPublish(lesson.id, nextVal);
      if (res.status === 200) {
        setFeedback(nextVal ? `تم نشر المحاضرة "${lesson.title}" بنجاح.` : `تم إخفاء المحاضرة "${lesson.title}" فوراً عن الطلاب.`);
        await loadData(true);
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || 'فشل تغيير حالة النشر.');
    } finally {
      setTogglingLessonId(null);
    }
  };

  // FR-06: Authorized Admin/Teacher Preview
  const handlePreview = async (lessonId: string) => {
    setPreviewError('');
    setPreviewData(null);
    try {
      const res = await brdEducationService.previewLesson(lessonId);
      setPreviewData(res.data);
    } catch (err: any) {
      setPreviewError(err?.response?.data?.message || 'تعذر فتح معاينة المحاضرة.');
    }
  };

  const openEditModal = (lesson: BrdVideoLibraryLesson, courseId?: string) => {
    setEditingLesson({ ...lesson, courseId });
    // HIGH-09: Convert UTC ISO string strictly to Africa/Cairo wall-clock for datetime-local input
    const cairoLocal = utcIsoToCairoDatetimeLocal(lesson.scheduledPublishAt);
    setEditForm({
      title: lesson.title || '',
      videoUrl: lesson.videoUrl || '',
      homeworkVideoUrl: lesson.homeworkVideoUrl || '',
      pdfUrl: lesson.pdfUrl || '',
      scheduledPublishAt: cairoLocal,
      prerequisiteAssessmentId: lesson.prerequisiteAssessmentId || '',
      prerequisitePassingScore:
        lesson.prerequisitePassingScore !== null && lesson.prerequisitePassingScore !== undefined
          ? String(lesson.prerequisitePassingScore)
          : '',
    });
  };

  const handleSaveLessonDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLesson) return;
    setSavingLesson(true);
    setError('');
    setFeedback('');
    try {
      // HIGH-09: Convert Africa/Cairo wall-clock input back to exact UTC ISO timestamp (DST-safe)
      const schedIso = editForm.scheduledPublishAt
        ? cairoDatetimeLocalToUtcIso(editForm.scheduledPublishAt)
        : null;
      await brdEducationService.updateLesson(editingLesson.id, {
        title: editForm.title.trim(),
        videoUrl: editForm.videoUrl.trim() || null,
        homeworkVideoUrl: editForm.homeworkVideoUrl.trim() || null,
        pdfUrl: editForm.pdfUrl.trim() || null,
        scheduledPublishAt: schedIso,
        prerequisiteAssessmentId: editForm.prerequisiteAssessmentId || null,
        prerequisitePassingScore: editForm.prerequisiteAssessmentId && editForm.prerequisitePassingScore !== ''
          ? Number(editForm.prerequisitePassingScore)
          : null,
      });
      setEditingLesson(null);
      setFeedback('تم تحديث إعدادات المحاضرة بنجاح.');
      await loadData(true);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'فشل حفظ إعدادات المحاضرة.');
    } finally {
      setSavingLesson(false);
    }
  };

  const visibleCourses =
    selectedCourseId === 'ALL' ? courses : courses.filter((c) => c.id === selectedCourseId);

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-6xl mx-auto" dir="rtl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            مكتبة الفيديوهات وإدارة المحتوى والترتيب
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            ترتيب الدورات والمحاضرات، النشر اليدوي والمجدول بتوقيت القاهرة (Africa/Cairo)، المعاينة الآمنة، وربط الامتحان الشرطي.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => loadData(false)}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <RefreshCw className="w-4 h-4" />
            تحديث
          </button>
          <button
            type="button"
            data-testid="save-course-order-btn"
            disabled={savingOrder || !orderDirty}
            onClick={handleSaveCourseOrder}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#9e1b1b] text-white text-sm font-semibold disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {savingOrder ? 'جاري الحفظ...' : 'حفظ ترتيب الدورات'}
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {feedback && (
        <div role="status" className="flex items-center gap-2 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* FR-03 Course filter */}
      <div className="flex flex-wrap items-center gap-3 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
        <Filter className="w-4 h-4 text-slate-500" />
        <label htmlFor="course-library-filter" className="text-sm font-medium text-slate-700 dark:text-slate-300">
          تصفية حسب الدورة:
        </label>
        <select
          id="course-library-filter"
          value={selectedCourseId}
          onChange={(e) => setSelectedCourseId(e.target.value)}
          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
        >
          <option value="ALL">جميع الدورات ({courses.length})</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              #{c.order} — {c.title}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="p-8 text-center text-slate-500">جاري تحميل الدورات والمحاضرات...</div>
      ) : visibleCourses.length === 0 ? (
        <div className="p-8 text-center rounded-xl border border-dashed border-slate-300 text-slate-500">
          لا توجد دورات متاحة حالياً في مكتبة الفيديو.
        </div>
      ) : (
        <div className="space-y-6">
          {visibleCourses.map((course, cIdx) => (
            <section
              key={course.id}
              data-testid={`course-card-${course.id}`}
              className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <span className="px-2.5 py-1 rounded-md bg-[#9e1b1b]/10 text-[#9e1b1b] font-bold text-xs">
                    ترتيب #{course.order}
                  </span>
                  <h2 className="font-bold text-slate-900 dark:text-white">{course.title}</h2>
                  <span className="text-xs text-slate-500">({course.lessons.length} محاضرات)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {selectedCourseId === 'ALL' && (
                    <>
                      <button
                        type="button"
                        aria-label="تحريك الدورة لأعلى"
                        disabled={cIdx === 0}
                        onClick={() => moveCourse(cIdx, -1)}
                        className="p-1.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="تحريك الدورة لأسفل"
                        disabled={cIdx === courses.length - 1}
                        onClick={() => moveCourse(cIdx, 1)}
                        className="p-1.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    data-testid={`save-lesson-order-${course.id}`}
                    disabled={savingLessonOrderCourseId === course.id || !dirtyLessonOrderCourseIds[course.id]}
                    onClick={() => handleSaveLessonOrder(course)}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold disabled:opacity-40"
                  >
                    {savingLessonOrderCourseId === course.id ? 'جاري الحفظ...' : 'حفظ ترتيب المحاضرات'}
                  </button>
                </div>
              </div>

              {course.lessons.length === 0 ? (
                <div className="p-4 text-sm text-slate-500">لا توجد محاضرات في هذه الدورة بعد.</div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {course.lessons.map((lesson, lIdx) => (
                    <div
                      key={lesson.id}
                      data-testid={`lesson-row-${lesson.id}`}
                      className="p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                            #{lesson.order}
                          </span>
                          <span className="font-semibold text-slate-900 dark:text-white">{lesson.title}</span>
                          <span
                            className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                              lesson.isPublished
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {lesson.isPublished ? 'منشور (نشط)' : 'مخفي / غير مدرج'}
                          </span>
                          {lesson.scheduledPublishAt && (
                            <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
                              <Calendar className="w-3 h-3" />
                              مجدول (القاهرة): {lesson.cairoScheduledTime || lesson.scheduledPublishAt}
                            </span>
                          )}
                          {lesson.prerequisiteAssessmentId && (
                            <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-purple-100 text-purple-800">
                              <ShieldCheck className="w-3 h-3" />
                              امتحان شرطي (نجاح ≥ {lesson.prerequisitePassingScore ?? 0})
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <Video className="w-3.5 h-3.5" />
                            فيديو الشرح: {lesson.videoUrl ? 'متاح' : 'غير مضاف'}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Video className="w-3.5 h-3.5" />
                            فيديو حل الواجب: {lesson.homeworkVideoUrl ? 'متاح' : 'غير مضاف'}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <FileText className="w-3.5 h-3.5" />
                            ملف الواجب PDF: {lesson.pdfUrl ? 'متاح' : 'غير مضاف'}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          aria-label="تحريك المحاضرة لأعلى"
                          disabled={lIdx === 0}
                          onClick={() => moveLesson(course.id, lIdx, -1)}
                          className="p-1.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="تحريك المحاضرة لأسفل"
                          disabled={lIdx === course.lessons.length - 1}
                          onClick={() => moveLesson(course.id, lIdx, 1)}
                          className="p-1.5 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          data-testid={`toggle-publish-${lesson.id}`}
                          disabled={togglingLessonId === lesson.id}
                          onClick={() => handleTogglePublish(lesson)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium disabled:opacity-40"
                        >
                          {lesson.isPublished ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          {lesson.isPublished ? 'إخفاء' : 'نشر'}
                        </button>
                        <button
                          type="button"
                          data-testid={`preview-lesson-${lesson.id}`}
                          onClick={() => handlePreview(lesson.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium"
                        >
                          <Play className="w-3.5 h-3.5" />
                          معاينة
                        </button>
                        <button
                          type="button"
                          data-testid={`edit-lesson-${lesson.id}`}
                          onClick={() => openEditModal(lesson, course.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium"
                        >
                          تعديل الروابط والجدولة
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      )}

      {/* FR-02 / FR-05 / FR-07 Edit Lesson Modal */}
      {editingLesson && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-xl w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg">تعديل المحاضرة الموحدة وإعدادات النشر</h3>
              <button type="button" onClick={() => setEditingLesson(null)} aria-label="إغلاق">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveLessonDetails} className="space-y-3">
              <div>
                <label className="block text-xs font-medium mb-1">عنوان المحاضرة</label>
                <input
                  type="text"
                  required
                  value={editForm.title}
                  onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">رابط فيديو الشرح (YouTube / Google Drive)</label>
                <input
                  type="url"
                  value={editForm.videoUrl}
                  onChange={(e) => setEditForm({ ...editForm, videoUrl: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">رابط فيديو حل الواجب</label>
                <input
                  type="url"
                  value={editForm.homeworkVideoUrl}
                  onChange={(e) => setEditForm({ ...editForm, homeworkVideoUrl: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">رابط ملف الواجب (PDF)</label>
                <input
                  type="url"
                  value={editForm.pdfUrl}
                  onChange={(e) => setEditForm({ ...editForm, pdfUrl: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">
                  موعد النشر المجدول (بتوقيت القاهرة Africa/Cairo — يظهر العنوان للطالب قبل الموعد دون كشف الرابط)
                </label>
                <input
                  type="datetime-local"
                  value={editForm.scheduledPublishAt}
                  onChange={(e) => setEditForm({ ...editForm, scheduledPublishAt: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">الامتحان الشرطي المطلوب (اختياري)</label>
                  <select
                    value={editForm.prerequisiteAssessmentId}
                    onChange={(e) => setEditForm({ ...editForm, prerequisiteAssessmentId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    <option value="">بدون امتحان شرطي</option>
                    {assessments
                      .filter((a) => !editingLesson?.courseId || !a.courseId || a.courseId === editingLesson.courseId)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.title}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">درجة النجاح المطلوبة</label>
                  <input
                    type="number"
                    min="0"
                    max="999.99"
                    step="0.01"
                    disabled={!editForm.prerequisiteAssessmentId}
                    value={editForm.prerequisitePassingScore}
                    onChange={(e) => setEditForm({ ...editForm, prerequisitePassingScore: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm disabled:opacity-50"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingLesson(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingLesson}
                  className="px-4 py-2 rounded-lg bg-[#9e1b1b] text-white text-sm font-semibold disabled:opacity-50"
                >
                  {savingLesson ? 'جاري الحفظ...' : 'حفظ التعديلات'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FR-06 Authorized Preview Modal */}
      {(previewData || previewError) && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" role="dialog" aria-modal="true" data-testid="preview-modal">
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg">
                معاينة المحاضرة المصرح بها: {previewData?.title || ''}
              </h3>
              <button type="button" onClick={() => { setPreviewData(null); setPreviewError(''); }} aria-label="إغلاق المعاينة">
                <X className="w-5 h-5" />
              </button>
            </div>
            {previewError ? (
              <div className="p-3 rounded-lg bg-red-50 text-red-700 text-sm">{previewError}</div>
            ) : (
              <div className="space-y-3">
                <div className="text-xs text-slate-500">
                  الحالة: {previewData.isPublished ? 'منشور' : 'مخفي / قبل النشر'}
                  {previewData.cairoScheduledTime ? ` • مجدول: ${previewData.cairoScheduledTime} (القاهرة)` : ''}
                </div>
                {toEmbedUrl(previewData.videoUrl) ? (
                  <iframe
                    title="معاينة فيديو الشرح"
                    src={toEmbedUrl(previewData.videoUrl)!}
                    className="w-full h-64 rounded-lg border"
                    allowFullScreen
                  />
                ) : sanitizeSafeUrl(previewData.videoUrl) ? (
                  <a
                    href={sanitizeSafeUrl(previewData.videoUrl)!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm text-[#9e1b1b] underline break-all"
                  >
                    <Video className="w-4 h-4" />
                    فتح فيديو الشرح
                  </a>
                ) : (
                  <div className="p-3 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs">
                    فيديو الشرح غير متوفر أو محجوب لعدم أمان الرابط.
                  </div>
                )}
                {previewData.homeworkVideoUrl && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">فيديو حل الواجب:</div>
                    {toEmbedUrl(previewData.homeworkVideoUrl) ? (
                      <iframe
                        title="معاينة فيديو حل الواجب"
                        src={toEmbedUrl(previewData.homeworkVideoUrl)!}
                        className="w-full h-56 rounded-lg border"
                        allowFullScreen
                      />
                    ) : sanitizeSafeUrl(previewData.homeworkVideoUrl) ? (
                      <a
                        href={sanitizeSafeUrl(previewData.homeworkVideoUrl)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-sm text-indigo-600 underline break-all"
                      >
                        <Video className="w-4 h-4" />
                        فتح فيديو حل الواجب
                      </a>
                    ) : (
                      <div className="p-2 rounded bg-amber-50 text-amber-800 text-xs">
                        تم حجب رابط فيديو حل الواجب لعدم مطابقته لمعايير الأمان.
                      </div>
                    )}
                  </div>
                )}
                {previewData.pdfUrl && (
                  sanitizeSafeUrl(previewData.pdfUrl) ? (
                    <a
                      href={sanitizeSafeUrl(previewData.pdfUrl)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm text-[#9e1b1b] underline"
                    >
                      <FileText className="w-4 h-4" />
                      فتح ملف الواجب PDF
                    </a>
                  ) : (
                    <div className="p-2 rounded bg-amber-50 text-amber-800 text-xs">
                      تم حجب رابط ملف الواجب PDF لعدم مطابقته لمعايير الأمان.
                    </div>
                  )
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
