import { useLanguage, t } from '../../contexts/LanguageContext';
import { useState, useEffect, useCallback } from 'react';
import { AlertTriangle, Brain, TrendingDown, Eye, X, RefreshCw } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { useTheme } from '../../contexts/ThemeContext';
import { analyticsApi } from '../../services/api';

export default function RiskDetectionPage() {
  const { t } = useLanguage();
  const { isDark } = useTheme();
  const [filter, setFilter] = useState('all');
  const [riskStudents, setRiskStudents] = useState<any[]>([]);
  const [riskBySubject, setRiskBySubject] = useState<any[]>([]);
  const [selectedStudent, setSelectedStudent] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchRiskData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await analyticsApi.get('/risk');
      setRiskStudents(res.data?.riskStudents || []);
      setRiskBySubject(res.data?.riskBySubject || []);
    } catch (err: any) {
      console.error('Failed to fetch risk data', err);
      setError(err?.response?.data?.message || 'تعذر تحميل بيانات مؤشرات الخطر. يرجى المحاولة مرة أخرى.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRiskData();
  }, [fetchRiskData]);

  const cardBg = isDark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200';
  const textPrimary = isDark ? 'text-white' : 'text-gray-900';
  const textSecondary = isDark ? 'text-gray-400' : 'text-gray-500';
  const tooltipStyle = { background: isDark ? '#1f2937' : '#fff', border: 'none', borderRadius: 12 };

  const riskColors = {
    'حرج': { bg: 'bg-red-100 dark:bg-red-900/20', text: 'text-red-700', border: 'border-red-200 dark:border-red-800' },
    'عالي': { bg: 'bg-orange-100 dark:bg-orange-900/20', text: 'text-orange-700', border: 'border-orange-200' },
    'متوسط': { bg: 'bg-yellow-100 dark:bg-yellow-900/20', text: 'text-yellow-700', border: 'border-yellow-200' },
  };

  const filtered = filter === 'all' ? riskStudents : riskStudents.filter(s => s.risk === filter);

  // NF-06: Compute real dynamic analysis from fetched riskStudents instead of hardcoded static percentages
  const criticalCount = riskStudents.filter(s => s.risk === 'حرج').length;
  const highCount = riskStudents.filter(s => s.risk === 'عالي').length;
  const avgRiskScore = riskStudents.length > 0
    ? Math.round(riskStudents.reduce((acc, s) => acc + (Number(s.riskScore) || 0), 0) / riskStudents.length)
    : 0;
  const topSubject = riskBySubject.length > 0
    ? [...riskBySubject].sort((a, b) => (b.count || 0) - (a.count || 0))[0]?.subject
    : null;

  return (
    <div className={`p-6 lg:p-8 ${isDark ? 'bg-gray-900' : 'bg-gray-50'} min-h-full`} dir="rtl">
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-gradient-to-br from-red-500 to-orange-500 rounded-2xl flex items-center justify-center">
            <Brain className="w-7 h-7 text-white" />
          </div>
          <div>
            <h1 className={`text-2xl font-bold ${textPrimary}`}>{t('كشف الطلاب في خطر')}</h1>
            <p className={textSecondary}>{t('نظام الذكاء الاصطناعي لاكتشاف حالات الخطر مبكراً والتدخل السريع')}</p>
          </div>
        </div>
        <button
          type="button"
          data-testid="risk-refresh-btn"
          onClick={fetchRiskData}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-gray-300 dark:border-gray-700 text-sm font-medium hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-50"
        >
          <RefreshCw className="w-4 h-4" />
          {t('تحديث')}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          data-testid="risk-error-alert"
          className="mb-6 p-4 rounded-xl border border-red-200 bg-red-50 dark:bg-red-900/20 dark:border-red-800 text-red-800 dark:text-red-300 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-sm"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{t(error)}</span>
          </div>
          <button
            type="button"
            data-testid="risk-retry-btn"
            onClick={fetchRiskData}
            className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
          >
            {t('إعادة المحاولة')}
          </button>
        </div>
      )}

      {/* Risk Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[
          { label: 'إجمالي في خطر', value: riskStudents.length, color: 'from-red-500 to-orange-500', icon: AlertTriangle },
          { label: 'حالات حرجة', value: riskStudents.filter(s => s.risk === 'حرج').length, color: 'from-red-600 to-red-700', icon: AlertTriangle },
          { label: 'خطر عالي', value: riskStudents.filter(s => s.risk === 'عالي').length, color: 'from-orange-500 to-red-500', icon: TrendingDown },
          { label: 'خطر متوسط', value: riskStudents.filter(s => s.risk === 'متوسط').length, color: 'from-yellow-500 to-orange-400', icon: AlertTriangle },
        ].map((stat, idx) => (
          <div key={idx} className={`${cardBg} border rounded-2xl p-5`}>
            <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${stat.color} flex items-center justify-center mb-3`}>
              <stat.icon className="w-5 h-5 text-white" />
            </div>
            <p className={`text-sm ${textSecondary}`}>{stat.label}</p>
            {loading ? (
               <div className="h-8 bg-gray-200 dark:bg-gray-700 animate-pulse rounded mt-1 w-1/2"></div>
            ) : (
               <p className={`text-2xl font-bold ${textPrimary} mt-1`}>{stat.value}</p>
            )}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        {/* Risk by Subject */}
        <div className={`${cardBg} border rounded-2xl p-6`}>
          <h2 className={`font-bold ${textPrimary} mb-6`}>{t('الخطر حسب المادة')}</h2>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={riskBySubject} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#374151' : '#f0f0f0'} />
              <XAxis type="number" tick={{ fill: isDark ? '#9ca3af' : '#6b7280', fontSize: 11 }} />
              <YAxis dataKey="subject" type="category" tick={{ fill: isDark ? '#9ca3af' : '#6b7280', fontSize: 11 }} width={70} />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar dataKey="count" fill="#ef4444" radius={[0, 6, 6, 0]} name={t('عدد الطلاب')} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* AI Analysis (Dynamic from real riskStudents data — NF-06) */}
        <div className={`lg:col-span-2 ${cardBg} border rounded-2xl p-6`}>
          <div className="flex items-center gap-2 mb-4">
            <Brain className="w-5 h-5 text-purple-600" />
            <h2 className={`font-bold ${textPrimary}`}>{t('تحليل مؤشرات الخطر الفعلي')}</h2>
          </div>
          {loading ? (
            <div className="py-8 text-center text-sm text-gray-500">{t('جاري تحليل البيانات...')}</div>
          ) : error ? (
            <div className="p-4 rounded-xl border border-red-200 bg-red-50 dark:bg-red-900/20 text-sm text-red-700 dark:text-red-300">
              {t('تعذر عرض التحليل بسبب فشل تحميل البيانات.')}
            </div>
          ) : riskStudents.length === 0 ? (
            <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-900/20 text-sm text-emerald-800 dark:text-emerald-300">
              {t('لا توجد حالات خطر مسجلة حالياً بناءً على بيانات المنصة الفعلية.')}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-xl border bg-red-50 dark:bg-red-900/20 border-red-200">
                <p className={`font-semibold ${textPrimary} mb-1`}>{t('ملخص الحالات المسجلة')}</p>
                <p className={`text-sm ${textSecondary}`}>
                  {t('إجمالي الطلاب في خطر:')} {riskStudents.length} ({criticalCount} {t('حرج')} • {highCount} {t('عالي')}) — {t('متوسط مؤشر الخطر:')} {avgRiskScore}%
                </p>
              </div>
              <div className="p-4 rounded-xl border bg-blue-50 dark:bg-blue-900/20 border-blue-200">
                <p className={`font-semibold ${textPrimary} mb-1`}>{t('توصية المتابعة')}</p>
                <p className={`text-sm ${textSecondary}`}>
                  {topSubject
                    ? `${t('أكثر المقررات تسجيلاً لحالات الخطر حالياً:')} ${topSubject}. ${t('يُنصح بمتابعة الحالات الحرجة والتواصل مع أولياء الأمور.')}`
                    : t('يُنصح بمراجعة ملفات الحالات الحرجة والتواصل مع الطلاب وأولياء أمورهم عبر التنبيهات.')}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-4 flex-wrap">
        {['all', 'حرج', 'عالي', 'متوسط'].map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-4 py-2 rounded-xl text-sm transition-colors ${
              filter === f
                ? 'bg-red-500 text-white'
                : isDark ? 'bg-gray-700 text-gray-300 hover:bg-gray-600' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
            }`}
          >
            {f === 'all' ? 'الكل' : `خطر ${f}`}
          </button>
        ))}
      </div>

      {/* Risk Students List */}
      <div className="space-y-4">
        {loading ? (
           <div className="text-center py-8">{t('جاري تحميل البيانات...')}</div>
        ) : error ? (
           <div className="text-center py-8 text-red-600 text-sm">{t('تعذر عرض قائمة الطلاب في خطر حالياً.')}</div>
        ) : filtered.length === 0 ? (
           <div className="text-center py-8 text-gray-500">{t('لا توجد حالات خطرة مسجلة')}</div>
        ) : filtered.map((student, idx) => {
          const riskStyle = riskColors[student.risk as keyof typeof riskColors] || riskColors['متوسط'];
          return (
            <div key={idx} className={`${cardBg} border rounded-2xl p-5`}>
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-red-400 to-orange-500 flex items-center justify-center text-white text-xl font-bold flex-shrink-0">
                    {student.name.charAt(0)}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className={`font-bold ${textPrimary}`}>{student.name}</h3>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${riskStyle.bg} ${riskStyle.text}`}>
                        {t('خطر')} {student.risk}
                      </span>
                    </div>
                    <p className={`text-sm ${textSecondary} mb-2`}>{student.grade} • {student.type} {t('• آخر نشاط:')} {student.lastActivity}</p>
                    
                    {/* Risk Score Bar */}
                    <div className="flex items-center gap-3 mb-3">
                      <span className={`text-xs ${textSecondary}`}>{t('مؤشر الخطر:')}</span>
                      <div className="flex-1 bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                        <div
                          className={`h-2 rounded-full ${student.riskScore >= 80 ? 'bg-red-500' : student.riskScore >= 60 ? 'bg-orange-500' : 'bg-yellow-500'}`}
                          style={{ width: `${student.riskScore}%` }}
                        />
                      </div>
                      <span className={`text-xs font-bold ${student.riskScore >= 80 ? 'text-red-600' : student.riskScore >= 60 ? 'text-orange-600' : 'text-yellow-600'}`}>
                        {student.riskScore}{t('٪')}
                      </span>
                    </div>

                    {/* Reasons */}
                    <div className="flex flex-wrap gap-2">
                      {student.reasons.map((reason: string, rIdx: number) => (
                        <span key={rIdx} className={`text-xs px-2 py-1 rounded-lg ${isDark ? 'bg-gray-700 text-gray-300' : 'bg-gray-100 text-gray-600'}`}>
                          ⚠️ {reason}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-col gap-2 flex-shrink-0">
                  <div className={`text-right mb-2`}>
                    <span className="text-2xl font-bold text-red-600">{student.avg}{t('٪')}</span>
                    <p className="text-xs text-red-500 font-medium">{student.trend}{t('٪ هذا الشهر')}</p>
                  </div>
                  <button
                    type="button"
                    data-testid={`risk-profile-btn-${idx}`}
                    onClick={() => setSelectedStudent(student)}
                    className="flex items-center gap-1 bg-gradient-to-l from-purple-600 to-indigo-600 text-white px-3 py-1.5 rounded-lg text-xs font-medium hover:opacity-90"
                  >
                    <Eye className="w-3 h-3" /> {t('تفاصيل الخطر')}
                  </button>
                  <span
                    data-testid={`risk-contact-readonly-${idx}`}
                    className="text-[11px] text-gray-500 dark:text-gray-400 text-center max-w-[140px]"
                  >
                    {t('المراسلة المباشرة غير مفعّلة في هذا الإصدار')}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* NF-06: Student Risk Profile Modal */}
      {selectedStudent && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          data-testid="risk-student-modal"
          onClick={() => setSelectedStudent(null)}
        >
          <div
            className={`${cardBg} border rounded-2xl max-w-lg w-full p-6 space-y-4`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className={`text-lg font-bold ${textPrimary}`}>{selectedStudent.name}</h3>
              <button type="button" onClick={() => setSelectedStudent(null)} aria-label="إغلاق">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className={`text-sm ${textSecondary}`}>
              {selectedStudent.grade} • {selectedStudent.type} • {t('مؤشر الخطر:')} {selectedStudent.riskScore}%
            </p>
            <div className="space-y-1.5">
              <p className={`text-xs font-semibold ${textPrimary}`}>{t('عوامل الخطر المرصودة:')}</p>
              {(selectedStudent.reasons || []).map((r: string, i: number) => (
                <div key={i} className={`text-xs p-2 rounded-lg ${isDark ? 'bg-gray-700 text-gray-200' : 'bg-gray-100 text-gray-700'}`}>
                  ⚠️ {r}
                </div>
              ))}
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
              {t('هذه النافذة للعرض والمتابعة فقط؛ لا يتوفر إرسال رسائل مباشرة أو اتصال خارجي بولي الأمر في هذا الإصدار.')}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold"
              >
                {t('إغلاق')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
