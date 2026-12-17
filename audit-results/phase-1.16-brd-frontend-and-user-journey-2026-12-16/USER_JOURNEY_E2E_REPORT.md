# Full User Journey Browser E2E Report (Phase 1.16)

**Runner:** `scratch/run_p116_browser_journeys.mjs` (`puppeteer` + Headless Microsoft Edge against live Vite `http://127.0.0.1:5173`, live backend services `4001/4002/4004/4005`, real PostgreSQL 15 `ox_digital_disposable_p112` on `127.0.0.1:5436`, real Redis 7 on `127.0.0.1:6386`).

## Summary: **4 / 4 Full Journeys PASSED (`P116_BROWSER_EXIT=0`, 0 uncaught `pageerror`s)**

| Journey | Scope & Acceptance Criteria | Actual Browser Result | Status |
|---|---|---|---|
| **Journey A** | Teacher login → `/teacher/brd-content` → course-grouped library (`AC-03`), hide toggle (`AC-05`), preview modal on hidden lecture (`AC-06`), re-publish, save lesson order + reload persistence (`AC-01`) | All API responses `200`, preview modal opened on hidden lecture, reload preserved saved order | **PASS** |
| **Journey B** | Online Student login → `/student/online/lecture/:lUnifiedId` (`AC-02`: explanation video + homework video + PDF), `/student/online/lecture/:lSchedId` (`AC-04`: title visible, ZERO `SECRET_SCHED_P116` in DOM), `/student/online/lecture/:lGatedId` (`AC-07`: `PREREQUISITE_EXAM_REQUIRED` lock banner, ZERO `SECRET_GATED_P116` in DOM) | All 3 lecture states rendered accurately with ZERO protected URL leakage | **PASS** |
| **Journey C & D** | Teacher `/teacher/center-tracking` → save `COMPLETED` homework status (`200`) → switch to Offline Exams tab → create exam (`201`, `maxScore: 50`) → enter `60` rejected in UI (`tracking-error`, no API call) → enter `47.5` saved (`200`) (`AC-08`) | Validated client + server bounds and persisted both records to PostgreSQL | **PASS** |
| **Journey E & Student Records** | Center Student login → `/student/center/offline-records` displays `COMPLETED` homework & `47.5` exam grade (`AC-08`) without online course enrollment → direct navigation to `/teacher/brd-content` blocked/redirected away from `/teacher` → Desktop/Tablet/Mobile RTL check (`0` overflow, `0` pageerrors) | All assertions passed cleanly | **PASS** |
