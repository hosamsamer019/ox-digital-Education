# Phase 1.10 — Deferred External Provider & Production Infrastructure Verification

Real payment activation and staging/production deployment remain strictly **PROHIBITED** until the following separately authorized items are completed:

1. **Paymob Official Interoperability (`NOT VERIFIED`):** No official Paymob webhook specification document exists in this repository. Verify exact HMAC field ordering, boolean vs string serialization, `is_auth`/`is_capture`/`is_standalone_payment`, and `integration_id` in an authorized Paymob sandbox.
2. **Fawry Official Interoperability (`NOT VERIFIED`):** No official Fawry webhook specification document exists in this repository. Verify exact SHA-256 callback field coverage (especially `paymentAmount` and `currency` signing) and `referenceNumber` vs `fawryRefNumber` mapping in an authorized Fawry sandbox.
3. **Production Docker Compose (`docker-compose.production.yml` — Untouched in Phase 1.10):** Requires explicit infrastructure authorization to add `HOST=0.0.0.0` (internal container binding), `REDIS_URL` + `depends_on: redis` for `user-service` and `analytics-service`, `VIDEO_TOKEN_SECRET`, and payment webhook secrets.
4. **Private Cloud Storage Bucket Migration:** Provision a dedicated non-public bucket for `assessment-assets` and migrate any legacy objects out of public buckets.
5. **Refund / Void / Overpayment Business Policy:** Define explicit business rules for `REFUNDED`, `VOIDED`, and overpayment handling (currently fail-closed / non-enrolling without inventing a refund policy).
6. **Live Redis & Live PostgreSQL Integration Suite:** Run authorized live cross-process Redis revocation and PostgreSQL advisory-lock/unique-constraint tests against a disposable staging environment.
