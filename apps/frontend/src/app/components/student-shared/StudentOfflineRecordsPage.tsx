import { useEffect, useState } from 'react';
import { FileCheck, ClipboardCheck, AlertCircle } from 'lucide-react';
import { brdEducationService } from '../../services/brdEducation.service';
import { useAuth } from '../../contexts/AuthContext';

const STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  COMPLETED: { label: 'مكتمل (COMPLETED)', cls: 'bg-emerald-100 text-emerald-800' },
  INCOMPLETE: { label: 'غير مكتمل (INCOMPLETE)', cls: 'bg-amber-100 text-amber-800' },
  MISSING: { label: 'غير مسلّم (MISSING)', cls: 'bg-red-100 text-red-800' },
};

export default function StudentOfflineRecordsPage({ studentIdProp }: { studentIdProp?: string }) {
  const { user } = useAuth();
  const targetId = studentIdProp || user?.id;
  const [data, setData] = useState<{ examGrades: any[]; homeworkRecords: any[] }>({ examGrades: [], homeworkRecords: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!targetId) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    brdEducationService
      .getStudentOfflineRecords(targetId)
      .then((res) => {
        if (cancelled) return;
        setData({
          examGrades: res.data?.examGrades || [],
          homeworkRecords: res.data?.homeworkRecords || [],
        });
      })
      .catch((err: any) => {
        if (cancelled) return;
        setError(err?.response?.data?.message || 'تعذر تحميل سجل واجبات وامتحانات السنتر.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [targetId]);

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6" dir="rtl" data-testid="student-offline-records">
      <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
        سجل واجبات وامتحانات السنتر الورقية
      </h1>

      {error && (
        <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 flex items-center gap-2 text-sm">
          <AlertCircle className="w-4 h-4" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="p-6 text-center text-slate-500">جاري التحميل...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <h2 className="font-bold text-base flex items-center gap-2">
              <FileCheck className="w-5 h-5 text-[#9e1b1b]" />
              حالة الواجب الورقي ({data.homeworkRecords.length})
            </h2>
            {data.homeworkRecords.length === 0 ? (
              <p className="text-sm text-slate-500">لا توجد سجلات واجب ورقي مسجلة حتى الآن.</p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {data.homeworkRecords.map((rec: any) => {
                  const st = STATUS_LABELS[rec.status] || { label: rec.status, cls: 'bg-slate-100 text-slate-800' };
                  return (
                    <div key={rec.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                      <div>
                        <div className="font-medium">{rec.lesson?.title || rec.lessonId}</div>
                        {rec.notes && <div className="text-xs text-slate-500">{rec.notes}</div>}
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${st.cls}`}>
                        {st.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <h2 className="font-bold text-base flex items-center gap-2">
              <ClipboardCheck className="w-5 h-5 text-indigo-600" />
              درجات الامتحانات الورقية ({data.examGrades.length})
            </h2>
            {data.examGrades.length === 0 ? (
              <p className="text-sm text-slate-500">لا توجد درجات امتحانات ورقية مسجلة حتى الآن.</p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {data.examGrades.map((g: any) => (
                  <div key={g.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                    <div>
                      <div className="font-medium">{g.exam?.name || 'امتحان ورقي'}</div>
                      <div className="text-xs text-slate-500">
                        {g.exam?.examDate ? new Date(g.exam.examDate).toLocaleDateString('ar-EG') : ''}
                      </div>
                    </div>
                    <span className="px-3 py-1 rounded-lg bg-indigo-50 text-indigo-800 font-bold text-sm">
                      {g.obtainedScore} / {g.exam?.maxScore}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
