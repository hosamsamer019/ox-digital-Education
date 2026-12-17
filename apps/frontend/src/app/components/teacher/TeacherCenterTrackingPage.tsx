import { useEffect, useState, useCallback, useRef } from 'react';
import {
  Search, Save, Plus, ClipboardCheck, FileCheck, AlertCircle, CheckCircle2, RefreshCw, Edit3, X
} from 'lucide-react';
import {
  brdEducationService,
  CenterHomeworkStatus,
  BrdVideoLibraryLesson,
  OfflineExamItem,
} from '../../services/brdEducation.service';

interface StudentRow {
  id: string;
  name: string;
  email: string;
  role: string;
}

export default function TeacherCenterTrackingPage() {
  const [activeTab, setActiveTab] = useState<'homework' | 'exams'>('homework');
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [lessons, setLessons] = useState<Array<BrdVideoLibraryLesson & { courseTitle: string }>>([]);
  const [exams, setExams] = useState<OfflineExamItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // FR-08 Homework state
  const [selectedLessonId, setSelectedLessonId] = useState('');
  const [hwDrafts, setHwDrafts] = useState<Record<string, CenterHomeworkStatus>>({});
  const [hwExisting, setHwExisting] = useState<Record<string, CenterHomeworkStatus>>({});
  const [allowHwOverwrite, setAllowHwOverwrite] = useState(true);
  const [savingHw, setSavingHw] = useState(false);

  // FR-09 Exam state
  const todayIso = new Date().toISOString().slice(0, 10);
  const [newExamForm, setNewExamForm] = useState({ name: '', examDate: todayIso, maxScore: '' });
  const [selectedExamId, setSelectedExamId] = useState('');
  const [scoreDrafts, setScoreDrafts] = useState<Record<string, string>>({});
  const [scoreExisting, setScoreExisting] = useState<Record<string, string>>({});
  const [scoreNotesDrafts, setScoreNotesDrafts] = useState<Record<string, string>>({});
  const [allowGradeOverwrite, setAllowGradeOverwrite] = useState(true);
  const [savingExam, setSavingExam] = useState(false);

  // HIGH-11: Offline Exam Editing state
  const [editingExam, setEditingExam] = useState(false);
  const [editExamForm, setEditExamForm] = useState({ name: '', examDate: '', maxScore: '' });

  const selectedLessonIdRef = useRef(selectedLessonId);
  selectedLessonIdRef.current = selectedLessonId;
  const selectedExamIdRef = useRef(selectedExamId);
  selectedExamIdRef.current = selectedExamId;

  const isValidTwoDecimal = (num: number) => Math.abs(num * 100 - Math.round(num * 100)) <= 1e-6;

  // MED-09: Stable loadAll with zero dependency on selectedLessonId/selectedExamId (no full reload on dropdown switch)
  const loadAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const [stuRes, libRes, exRes] = await Promise.all([
        brdEducationService.getStudents().catch(() => ({ data: { users: [] } })),
        brdEducationService.getVideoLibrary().catch(() => ({ data: { courses: [] } })),
        brdEducationService.listOfflineExams().catch(() => ({ data: { data: [] } })),
      ]);
      const rawUsers = stuRes.data?.users || stuRes.data?.data || stuRes.data || [];
      const stuList = (Array.isArray(rawUsers) ? rawUsers : []).filter((u: any) =>
        ['CENTER_STUDENT', 'ONLINE_STUDENT', 'STUDENT'].includes(String(u.role || '').toUpperCase())
      );
      setStudents(stuList);

      const flatLessons: Array<BrdVideoLibraryLesson & { courseTitle: string }> = [];
      for (const c of libRes.data?.courses || []) {
        for (const l of c.lessons || []) {
          flatLessons.push({ ...l, courseTitle: c.title });
        }
      }
      setLessons(flatLessons);
      if (!selectedLessonIdRef.current && flatLessons.length > 0) {
        setSelectedLessonId(flatLessons[0].id);
      }

      const loadedExams = exRes.data?.data || [];
      setExams(loadedExams);
      if (!selectedExamIdRef.current && loadedExams.length > 0) {
        setSelectedExamId(loadedExams[0].id);
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || 'تعذر تحميل بيانات متابعة السنتر.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Load existing homework records for selected lesson (with cancellation guard)
  useEffect(() => {
    if (!selectedLessonId) return;
    let cancelled = false;
    brdEducationService
      .listCenterHomework({ lessonId: selectedLessonId })
      .then((res) => {
        if (cancelled) return;
        const map: Record<string, CenterHomeworkStatus> = {};
        for (const rec of res.data?.data || []) {
          map[rec.studentId] = rec.status;
        }
        setHwExisting(map);
        setHwDrafts(map);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedLessonId]);

  // Populate existing grades when selectedExamId changes
  useEffect(() => {
    const ex = exams.find((e) => e.id === selectedExamId);
    if (!ex) return;
    const map: Record<string, string> = {};
    const notesMap: Record<string, string> = {};
    for (const g of ex.grades || []) {
      map[g.studentId] = String(g.obtainedScore);
      if (g.notes) notesMap[g.studentId] = g.notes;
    }
    setScoreExisting(map);
    setScoreDrafts(map);
    setScoreNotesDrafts(notesMap);
    setEditingExam(false);
  }, [selectedExamId, exams]);

  const filteredStudents = students.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (s.name || '').toLowerCase().includes(q) ||
      (s.email || '').toLowerCase().includes(q) ||
      s.id.toLowerCase().includes(q)
    );
  });

  const handleSaveHomework = async () => {
    if (!selectedLessonId) {
      setError('يرجى اختيار المحاضرة أولاً.');
      return;
    }
    // MED-10: When allowHwOverwrite is false, only submit newly added rows (skip already-saved unchanged rows)
    const entries = Object.entries(hwDrafts)
      .filter(([studentId, st]) => {
        if (!['COMPLETED', 'INCOMPLETE', 'MISSING'].includes(st)) return false;
        if (!allowHwOverwrite && hwExisting[studentId] !== undefined) return false;
        return true;
      })
      .map(([studentId, status]) => ({ studentId, lessonId: selectedLessonId, status }));
    if (entries.length === 0) {
      setError(
        allowHwOverwrite
          ? 'يرجى تحديد حالة واجب لطالب واحد على الأقل.'
          : 'لا توجد سجلات جديدة للحفظ (فعّل خيار السماح بالتحديث لتعديل السجلات السابقة).'
      );
      return;
    }
    setSavingHw(true);
    setError('');
    setFeedback('');
    try {
      const res = await brdEducationService.recordCenterHomeworkBulk(entries, allowHwOverwrite);
      setFeedback(`تم حفظ ${res.data?.savedCount ?? entries.length} سجل واجب بنجاح.`);
      const refresh = await brdEducationService.listCenterHomework({ lessonId: selectedLessonId });
      const map: Record<string, CenterHomeworkStatus> = {};
      for (const rec of refresh.data?.data || []) map[rec.studentId] = rec.status;
      setHwExisting(map);
      setHwDrafts(map);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'فشل حفظ حالات الواجب.');
    } finally {
      setSavingHw(false);
    }
  };

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    const maxNum = Number(newExamForm.maxScore);
    if (
      !newExamForm.name.trim() ||
      !newExamForm.examDate ||
      !Number.isFinite(maxNum) ||
      maxNum <= 0 ||
      maxNum > 9999.99 ||
      !isValidTwoDecimal(maxNum)
    ) {
      setError('يرجى إدخال اسم الامتحان وتاريخه ودرجة عظمى صالحة (بين 0.01 و 9999.99 بحد أقصى خانتين عشريتين).');
      return;
    }
    setSavingExam(true);
    setError('');
    setFeedback('');
    try {
      const res = await brdEducationService.createOfflineExam({
        name: newExamForm.name.trim(),
        examDate: new Date(newExamForm.examDate).toISOString(),
        maxScore: maxNum,
      });
      setNewExamForm({ name: '', examDate: todayIso, maxScore: '' });
      setFeedback(`تم إنشاء الامتحان الورقي "${res.data?.name}" بنجاح.`);
      await loadAll(true);
      if (res.data?.id) setSelectedExamId(res.data.id);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'فشل إنشاء الامتحان الورقي.');
    } finally {
      setSavingExam(false);
    }
  };

  // HIGH-11: Open & save offline exam edit form
  const handleStartEditExam = () => {
    const ex = exams.find((e) => e.id === selectedExamId);
    if (!ex) return;
    setEditExamForm({
      name: ex.name,
      examDate: ex.examDate ? new Date(ex.examDate).toISOString().slice(0, 10) : todayIso,
      maxScore: String(ex.maxScore),
    });
    setEditingExam(true);
    setError('');
    setFeedback('');
  };

  const handleUpdateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    const ex = exams.find((item) => item.id === selectedExamId);
    if (!ex) return;
    const maxNum = Number(editExamForm.maxScore);
    if (
      !editExamForm.name.trim() ||
      !editExamForm.examDate ||
      !Number.isFinite(maxNum) ||
      maxNum <= 0 ||
      maxNum > 9999.99 ||
      !isValidTwoDecimal(maxNum)
    ) {
      setError('يرجى إدخال اسم صالح وتاريخ ودرجة عظمى صالحة (بحد أقصى خانتين عشريتين).');
      return;
    }
    const highestRecorded = (ex.grades || []).reduce((acc, g) => Math.max(acc, Number(g.obtainedScore) || 0), 0);
    if (highestRecorded > maxNum) {
      setError(`لا يمكن تقليل الدرجة العظمى إلى ${maxNum} لأن هناك درجة طالب مسجلة بقيمة ${highestRecorded}.`);
      return;
    }
    setSavingExam(true);
    setError('');
    setFeedback('');
    try {
      await brdEducationService.updateOfflineExam(ex.id, {
        name: editExamForm.name.trim(),
        examDate: new Date(editExamForm.examDate).toISOString(),
        maxScore: maxNum,
      });
      setEditingExam(false);
      setFeedback('تم تحديث بيانات الامتحان الورقي بنجاح.');
      await loadAll(true);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'فشل تحديث بيانات الامتحان الورقي.');
    } finally {
      setSavingExam(false);
    }
  };

  const handleSaveGrades = async () => {
    const exam = exams.find((e) => e.id === selectedExamId);
    if (!exam) {
      setError('يرجى اختيار امتحان أولاً.');
      return;
    }
    const maxScore = Number(exam.maxScore);
    const grades: Array<{ studentId: string; obtainedScore: number; notes?: string }> = [];
    for (const [studentId, rawVal] of Object.entries(scoreDrafts)) {
      if (rawVal === '' || rawVal === undefined) continue;
      // MED-10: When allowGradeOverwrite is false, skip already-saved grades
      if (!allowGradeOverwrite && scoreExisting[studentId] !== undefined) continue;
      const num = Number(rawVal);
      if (!Number.isFinite(num) || num < 0 || num > maxScore || !isValidTwoDecimal(num)) {
        setError(`درجة غير صالحة (${rawVal}): يجب أن تكون بين 0 و ${maxScore} (بحد أقصى خانتين عشريتين).`);
        return;
      }
      grades.push({
        studentId,
        obtainedScore: num,
        ...(scoreNotesDrafts[studentId] ? { notes: scoreNotesDrafts[studentId] } : {}),
      });
    }
    if (grades.length === 0) {
      setError(
        allowGradeOverwrite
          ? 'يرجى إدخال درجة لطالب واحد على الأقل.'
          : 'لا توجد درجات جديدة للحفظ (فعّل خيار السماح بالتعديل لتحديث الدرجات المسجلة مسبقاً).'
      );
      return;
    }
    setSavingExam(true);
    setError('');
    setFeedback('');
    try {
      const res = await brdEducationService.recordOfflineExamGradesBulk(exam.id, grades, allowGradeOverwrite);
      setFeedback(`تم حفظ ${res.data?.savedCount ?? grades.length} درجة بنجاح.`);
      await loadAll(true);
    } catch (err: any) {
      setError(err?.response?.data?.message || 'فشل حفظ درجات الامتحان.');
    } finally {
      setSavingExam(false);
    }
  };

  const selectedExam = exams.find((e) => e.id === selectedExamId) || null;
  const hwDirtyCount = Object.keys(hwDrafts).filter((id) => hwDrafts[id] !== hwExisting[id]).length;

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-6xl mx-auto" dir="rtl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            متابعة واجبات وامتحانات السنتر الورقية
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            تسجيل حالات الواجب الورقي (مكتمل / غير مكتمل / غير مسلّم) ودرجات الامتحانات الورقية لطلاب السنتر.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadAll(false)}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm"
        >
          <RefreshCw className="w-4 h-4" />
          تحديث
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          data-testid="tab-center-homework"
          onClick={() => { setActiveTab('homework'); setError(''); setFeedback(''); }}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 inline-flex items-center gap-2 ${
            activeTab === 'homework' ? 'border-[#9e1b1b] text-[#9e1b1b]' : 'border-transparent text-slate-600'
          }`}
        >
          <FileCheck className="w-4 h-4" />
          متابعة الواجب الورقي (FR-08)
        </button>
        <button
          type="button"
          data-testid="tab-offline-exams"
          onClick={() => { setActiveTab('exams'); setError(''); setFeedback(''); }}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 inline-flex items-center gap-2 ${
            activeTab === 'exams' ? 'border-[#9e1b1b] text-[#9e1b1b]' : 'border-transparent text-slate-600'
          }`}
        >
          <ClipboardCheck className="w-4 h-4" />
          درجات امتحانات السنتر الورقية (FR-09)
        </button>
      </div>

      {error && (
        <div role="alert" data-testid="tracking-error" className="flex items-center gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {feedback && (
        <div role="status" data-testid="tracking-feedback" className="flex items-center gap-2 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Search bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          data-testid="center-student-search"
          placeholder="ابحث عن الطالب بالاسم أو البريد أو الكود..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pr-10 pl-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
        />
      </div>

      {loading ? (
        <div className="p-8 text-center text-slate-500">جاري التحميل...</div>
      ) : activeTab === 'homework' ? (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="lesson-select" className="text-sm font-medium">المحاضرة:</label>
              <select
                id="lesson-select"
                data-testid="homework-lesson-select"
                value={selectedLessonId}
                onChange={(e) => setSelectedLessonId(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                {lessons.length === 0 && <option value="">لا توجد محاضرات</option>}
                {lessons.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.courseTitle} — #{l.order} {l.title}
                  </option>
                ))}
              </select>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={allowHwOverwrite}
                  onChange={(e) => setAllowHwOverwrite(e.target.checked)}
                />
                السماح بتحديث السجلات المسجلة مسبقاً
              </label>
            </div>
            <button
              type="button"
              data-testid="save-center-homework-btn"
              disabled={savingHw}
              onClick={handleSaveHomework}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#9e1b1b] text-white text-sm font-semibold disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {savingHw ? 'جاري الحفظ...' : `حفظ الواجبات${hwDirtyCount > 0 ? ` (${hwDirtyCount} تعديل)` : ''}`}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 dark:bg-slate-800 text-xs text-slate-600">
                <tr>
                  <th className="p-3">الطالب</th>
                  <th className="p-3">النوع</th>
                  <th className="p-3">حالة الواجب الورقي</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredStudents.map((s) => (
                  <tr key={s.id} data-testid={`hw-student-row-${s.id}`}>
                    <td className="p-3">
                      <div className="font-medium">{s.name}</div>
                      <div className="text-xs text-slate-500">{s.email}</div>
                    </td>
                    <td className="p-3 text-xs">{s.role === 'CENTER_STUDENT' ? 'طالب سنتر' : 'طالب أونلاين'}</td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-1.5">
                        {([
                          ['COMPLETED', 'مكتمل (COMPLETED)', 'bg-emerald-600 text-white'],
                          ['INCOMPLETE', 'غير مكتمل (INCOMPLETE)', 'bg-amber-500 text-white'],
                          ['MISSING', 'غير مسلّم (MISSING)', 'bg-red-600 text-white'],
                        ] as const).map(([st, label, activeCls]) => (
                          <button
                            key={st}
                            type="button"
                            data-testid={`hw-status-${s.id}-${st}`}
                            onClick={() => setHwDrafts((prev) => ({ ...prev, [s.id]: st }))}
                            className={`px-2.5 py-1 rounded-md text-xs font-medium border ${
                              hwDrafts[s.id] === st
                                ? `${activeCls} border-transparent`
                                : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Create Offline Exam Form */}
          <form
            onSubmit={handleCreateExam}
            className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3"
          >
            <h2 className="font-bold text-base flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#9e1b1b]" />
              إنشاء امتحان سنتر ورقي جديد
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                type="text"
                data-testid="offline-exam-name"
                placeholder="اسم الامتحان (مثال: امتحان الشهر الأول)"
                value={newExamForm.name}
                onChange={(e) => setNewExamForm({ ...newExamForm, name: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm sm:col-span-2"
              />
              <input
                type="date"
                data-testid="offline-exam-date"
                value={newExamForm.examDate}
                onChange={(e) => setNewExamForm({ ...newExamForm, examDate: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
              <input
                type="number"
                data-testid="offline-exam-max"
                min="0.01"
                max="9999.99"
                step="0.01"
                placeholder="الدرجة العظمى"
                value={newExamForm.maxScore}
                onChange={(e) => setNewExamForm({ ...newExamForm, maxScore: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
            <button
              type="submit"
              data-testid="create-offline-exam-btn"
              disabled={savingExam}
              className="px-4 py-2 rounded-lg bg-[#9e1b1b] text-white text-sm font-semibold disabled:opacity-50"
            >
              إنشاء الامتحان
            </button>
          </form>

          {/* Record Grades for Selected Exam */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <label htmlFor="exam-select" className="text-sm font-medium">اختر الامتحان:</label>
                <select
                  id="exam-select"
                  data-testid="offline-exam-select"
                  value={selectedExamId}
                  onChange={(e) => setSelectedExamId(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                >
                  {exams.length === 0 && <option value="">لا توجد امتحانات ورقية بعد</option>}
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.name} (العظمى: {ex.maxScore})
                    </option>
                  ))}
                </select>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={allowGradeOverwrite}
                    onChange={(e) => setAllowGradeOverwrite(e.target.checked)}
                  />
                  السماح بتعديل الدرجات المسجلة مسبقاً
                </label>
                {selectedExam && !editingExam && (
                  <button
                    type="button"
                    data-testid="edit-offline-exam-btn"
                    onClick={handleStartEditExam}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    تعديل بيانات الامتحان
                  </button>
                )}
              </div>
              <button
                type="button"
                data-testid="save-offline-grades-btn"
                disabled={savingExam || !selectedExam}
                onClick={handleSaveGrades}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#9e1b1b] text-white text-sm font-semibold disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                حفظ الدرجات
              </button>
            </div>

            {/* HIGH-11: Inline Offline Exam Edit Form */}
            {selectedExam && editingExam && (
              <form
                onSubmit={handleUpdateExam}
                data-testid="edit-offline-exam-form"
                className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    تعديل بيانات الامتحان المحدد (العظمى الحالية: {selectedExam.maxScore})
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingExam(false)}
                    aria-label="إغلاق تعديل الامتحان"
                    className="text-slate-500 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <input
                    type="text"
                    data-testid="edit-offline-exam-name"
                    value={editExamForm.name}
                    onChange={(e) => setEditExamForm({ ...editExamForm, name: e.target.value })}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm sm:col-span-2"
                  />
                  <input
                    type="date"
                    data-testid="edit-offline-exam-date"
                    value={editExamForm.examDate}
                    onChange={(e) => setEditExamForm({ ...editExamForm, examDate: e.target.value })}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                  <input
                    type="number"
                    data-testid="edit-offline-exam-max"
                    min="0.01"
                    max="9999.99"
                    step="0.01"
                    value={editExamForm.maxScore}
                    onChange={(e) => setEditExamForm({ ...editExamForm, maxScore: e.target.value })}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingExam(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    data-testid="save-edit-offline-exam-btn"
                    disabled={savingExam}
                    className="px-3 py-1.5 rounded-lg bg-[#9e1b1b] text-white text-xs font-semibold disabled:opacity-50"
                  >
                    حفظ تعديلات الامتحان
                  </button>
                </div>
              </form>
            )}

            {selectedExam && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead className="bg-slate-50 dark:bg-slate-800 text-xs text-slate-600">
                    <tr>
                      <th className="p-3">الطالب</th>
                      <th className="p-3">الدرجة المحصلة (من {selectedExam.maxScore})</th>
                      <th className="p-3">ملاحظات (اختياري)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {filteredStudents.map((s) => (
                      <tr key={s.id}>
                        <td className="p-3">
                          <div className="font-medium">{s.name}</div>
                          <div className="text-xs text-slate-500">{s.email}</div>
                        </td>
                        <td className="p-3">
                          <input
                            type="number"
                            min="0"
                            max={selectedExam.maxScore}
                            step="0.01"
                            data-testid={`grade-input-${s.id}`}
                            placeholder={`0 - ${selectedExam.maxScore}`}
                            value={scoreDrafts[s.id] ?? ''}
                            onChange={(e) => setScoreDrafts((prev) => ({ ...prev, [s.id]: e.target.value }))}
                            className="w-36 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                          />
                        </td>
                        <td className="p-3">
                          <input
                            type="text"
                            data-testid={`grade-note-${s.id}`}
                            placeholder="ملاحظة..."
                            value={scoreNotesDrafts[s.id] ?? ''}
                            onChange={(e) => setScoreNotesDrafts((prev) => ({ ...prev, [s.id]: e.target.value }))}
                            className="w-44 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
