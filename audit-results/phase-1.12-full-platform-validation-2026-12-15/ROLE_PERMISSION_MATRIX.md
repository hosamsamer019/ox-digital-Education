# Role Permission Matrix (Phase 1.12)

| Role (`enum Role`) | Synthetic Test Account | Portal Login | Permitted Core Actions (Verified) | Denied Actions (Verified) |
|---|---|---|---|---|
| `ADMIN` (`isPrimaryManager: true`) | `p112.manager.a@ox-verify.invalid`, `p112.manager.b@example.test` | `PRIMARY_MANAGER` & `ADMIN` (`200`) | Admin analytics (own institution only), pricing/discounts, cashbox management, reversal requests | Cross-institution analytics (`totalRevenue: 0` isolation), initiating student course payments (`403`) |
| `ADMIN` (`isPrimaryManager: false`) | `p112.nonpm.admin.a@ox-verify.invalid` | Rejected on `PRIMARY_MANAGER` (`401`) | None on canonical PM endpoints | Canonical Primary Manager login (`401`), `/api/analytics/admin` (`403`) |
| `PRIMARY_MANAGER` (legacy) | `p112.legacy.pm.a@ox-verify.invalid` | Rejected on `PRIMARY_MANAGER` (`401`) | Barred from canonical PM login | Canonical Primary Manager login (`401`) |
| `ACCOUNTANT` | `p112.accountant.a@ox-verify.invalid` | `ACCOUNTANT` (`200`) | Branch collections, reversal approval (dual control) | Initiating student payments (`403`), pricing changes (`403`), cross-branch ops (`403`) |
| `TEACHER` | `p112.teacher.a@ox-verify.invalid` | `TEACHER` (`200`) | Own courses, assessments, assigned students, collections | Initiating student payments (`403`), other teachers' courses/students (`403`), reversals (`403`) |
| `ONLINE_STUDENT` | `p112.student.online.a@ox-verify.invalid`, `p112.student.online.b@example.test` | `ONLINE_STUDENT` (`200`) | Free course enroll (`201`), paid course payment + enrolled assessments (sanitized) | Free enroll on paid courses (`402`), cross-institution enroll (`403`), unenrolled assessment listing, `/api/analytics/admin` (`403`) |
| `CENTER_STUDENT` | `p112.student.center.a@ox-verify.invalid` | `CENTER_STUDENT` (`200`) | Paid course webhook enrollment, teacher-scoped access | Same restrictions as `ONLINE_STUDENT` |
| `PARENT` | `p112.parent.a@ox-verify.invalid` | `PARENT` (`200`) | `/api/analytics/parent` for linked children (no password hashes) | Other students' reports (`403`), admin analytics (`403`). *(Open medium follow-up: restrict `GET /api/assessments` for `PARENT` role.)* |
| Disabled Account (`deletedAt != null`) | `p112.disabled.student.a@ox-verify.invalid` | Rejected (`401`) | None | Login (`401`), all protected routes (`401`) |
