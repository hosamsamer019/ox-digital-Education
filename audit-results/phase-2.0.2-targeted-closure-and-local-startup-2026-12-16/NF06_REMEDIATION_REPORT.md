# Phase 2.0.2 — NF-06 Remediation Report

**Finding:** `NF-06` — `RiskDetectionPage` actions and API error handling  
**Status:** `CLOSED (VERIFIED)`

---

## 1. Problem Identified in Phase 2.0.1 Independent Audit

In `apps/frontend/src/app/components/admin/RiskDetectionPage.tsx`:
1. Each student risk row displayed `"رسالة"` (Message) and `"ولي الأمر"` (Parent) action buttons that navigated generically to `/admin/students` with no student context, misleading users into expecting direct messaging or parent contact workflows that do not exist in the current scope.
2. API load failures (`GET /api/ai/risk-analysis`) were caught and silently collapsed into empty state (`"لا يوجد طلاب معرضون لخطر الانقطاع حالياً!"`), masking real backend/network errors and giving the user no error feedback or retry control.

---

## 2. Exact Source-Code Changes

**Modified File:** `apps/frontend/src/app/components/admin/RiskDetectionPage.tsx`

1. **Removed misleading contextless actions:**
   - Removed `"رسالة"` (`risk-message-btn-*`) and `"ولي الأمر"` (`risk-parent-btn-*`) buttons and removed unused `useNavigate`, `Phone`, and `MessageCircle` imports.
   - Retained the genuine student-specific `"تفاصيل الخطر"` (`risk-profile-btn-${idx}`) button opening `risk-student-modal` with the student's actual risk score, risk factors, and recommended action.
   - Added an explicit, honest read-only messaging notice (`data-testid="risk-contact-readonly-${idx}"`): `"المراسلة المباشرة غير مفعّلة في هذا الإصدار"`.
2. **Added explicit API error handling and retry:**
   - Added `error` state (`useState<string | null>(null)`) and extracted `fetchRiskData` via `useCallback(..., [])` with empty dependency array (translating `t(error)` at render time to avoid any re-fetch render loop when `useLanguage()` returns a fresh `t` reference).
   - On API failure, set a clear Arabic error message rendered inside a visible `role="alert"` banner (`data-testid="risk-error-alert"`) with a working `"إعادة المحاولة"` retry button (`data-testid="risk-retry-btn"`), plus a header `"تحديث"` refresh button (`data-testid="risk-refresh-btn"`).
   - Guarded both the AI Analysis card and the At-Risk Students card (`{!loading && error ? ... : students.length > 0 ? ... : ...}`) so API errors are never masked as `"لا توجد حالات خطرة مسجلة"`.

---

## 3. Regression Test Coverage

**Modified Test File:** `apps/frontend/src/app/test/Phase20StabilityAndUiRepair.test.tsx`

Upgraded the `NF-06` test to verify end-to-end component behavior:
- Initial `GET /api/ai/risk-analysis` rejection renders `risk-error-alert` and does **not** render the empty-state message.
- Clicking `risk-retry-btn` re-invokes `/api/ai/risk-analysis`, clears the error banner, and renders the returned at-risk student.
- Confirms `risk-message-btn-0` and `risk-parent-btn-0` are absent from the DOM.
- Confirms `risk-contact-readonly-0` is rendered.
- Confirms clicking `risk-profile-btn-0` opens `risk-student-modal` with the student's details.
