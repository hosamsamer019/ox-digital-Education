# Complete Real User Journeys Report (Phase 1.13)

**Infrastructure:** Real PostgreSQL 15 (`ox_digital_disposable_p112` on `127.0.0.1:5436`), real Redis 7 (`127.0.0.1:6386`), live `auth-service` (`4001`), `user-service` (`4002`), `course-service` (`4004`), `analytics-service` (`4005`).

## Results: 10 / 10 PASSED (`JOURNEYS_EXIT=0`)
1. `M4-same-second logout revokes old JTI while immediate re-login stays valid (200)` — **PASS**
2. `M1-PARENT and ACCOUNTANT blocked from GET /api/assessments (403)` — **PASS**
3. `M3-non-student blocked from enrollCourse (403) and unknown payment provider returns 400` — **PASS**
4. `JOURNEY-MANAGER-lists own institution users and admin analytics without password hashes` — **PASS** (verified zero cross-tenant Inst B users and zero password hashes)
5. `JOURNEY-ACCOUNTANT-views branch cashboxes (200) and blocked from Manager-only pricing/admin analytics (403)` — **PASS**
6. `JOURNEY-TEACHER-creates course, assessment, and homework in Inst A` — **PASS**
7. `JOURNEY-STUDENT-enrolls, starts & submits assessment (graded, no leak), submits homework, views overview` — **PASS** (verified unsanitized `assessment` stripped & client-supplied `grade: 999` rejected)
8. `JOURNEY-PARENT-views linked child overview (200) and denied unlinked student report (403)` — **PASS**
9. `M2-analytics Stripe webhook CREATE path rejects underpaid course enrollment` — **PASS**
10. `JOURNEY-NOTIFICATIONS-user fetches own notifications (200)` — **PASS**
