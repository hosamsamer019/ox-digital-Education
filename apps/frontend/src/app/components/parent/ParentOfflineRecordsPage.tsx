import React from 'react';
import { ClipboardList } from 'lucide-react';
import { useSelectedChild } from './useSelectedChild';
import { ChildSelector } from './ChildSelector';
import StudentOfflineRecordsPage from '../student-shared/StudentOfflineRecordsPage';

export default function ParentOfflineRecordsPage() {
  const {
    children,
    selectedChildId,
    selectChild,
    loading,
    error,
    refetchChildren,
  } = useSelectedChild();

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-5xl mx-auto" dir="rtl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ClipboardList className="w-6 h-6 text-[#9e1b1b]" />
            واجبات السنتر ودرجات الامتحانات الورقية (للأبناء)
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            عرض للقراءة فقط لسجلات واجبات السنتر ونتائج الامتحانات الورقية للأبناء المرتبطين بحسابك.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-slate-500">جاري تحميل قائمة الأبناء...</div>
      ) : error ? (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center justify-between gap-2">
          <span>{error}</span>
          <button
            type="button"
            onClick={refetchChildren}
            className="px-3 py-1 rounded bg-red-600 text-white text-xs"
          >
            إعادة المحاولة
          </button>
        </div>
      ) : children.length === 0 ? (
        <div className="p-8 rounded-xl border border-slate-200 dark:border-slate-800 text-center text-slate-500 text-sm">
          لا يوجد أبناء مرتبطون بحساب ولي الأمر حالياً.
        </div>
      ) : (
        <div className="space-y-4">
          <ChildSelector
            childrenList={children}
            selectedChildId={selectedChildId}
            onSelectChild={selectChild}
          />
          {selectedChildId && (
            <StudentOfflineRecordsPage studentIdProp={selectedChildId} />
          )}
        </div>
      )}
    </div>
  );
}
