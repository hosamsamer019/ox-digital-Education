# Phase 2.5.1 — Google Cloud Service Account Setup Requirements

This document defines the minimum required Google Cloud configuration to enable server-side Google Drive video streaming in `services/course-service`, strictly distinguishing **Verified Implementation Requirements** (observed in workspace source code) from **Google Cloud / Workspace Platform Requirements & Assumptions**.

---

## 1. Verified Implementation Requirements (From Source Code)

| Requirement | Verified Value / Behavior | Code Evidence |
|---|---|---|
| Authentication Protocol | OAuth 2.0 JWT Bearer Grant (`urn:ietf:params:oauth:grant-type:jwt-bearer`) signed with `RS256` (`RSA-SHA256`) | `googleDriveStream.service.ts:124-166` |
| OAuth Token Endpoint | Strictly pinned to `https://oauth2.googleapis.com/token` (ignores untrusted `token_uri` in JSON) | `googleDriveStream.service.ts:6, 76, 94, 108, 171` |
| OAuth Scope | Strictly `https://www.googleapis.com/auth/drive.readonly` (read-only) | `googleDriveStream.service.ts:5, 130` |
| Domain-Wide Delegation (`sub` claim) | **NOT USED & NOT REQUIRED** — JWT claim omits `sub` | `googleDriveStream.service.ts:128-134` |
| Google Drive API Endpoints | `GET https://www.googleapis.com/drive/v3/files/{fileId}?fields=id,mimeType,size&supportsAllDrives=true` and `?alt=media&supportsAllDrives=true` | `googleDriveStream.service.ts:7, 217, 289` |
| Required Credential Fields | `client_email` (Service Account email) and `private_key` (RSA PEM private key) | `googleDriveStream.service.ts:33-37, 71, 90, 104` |
| Shared Drives Compatibility | `supportsAllDrives=true` is enabled on both metadata and media calls | `googleDriveStream.service.ts:217, 289` |

---

## 2. Google Cloud Platform Requirements

1. **Google Cloud Project:**
   - One dedicated Google Cloud project (e.g., `ox-digital-media-streaming`) owned by the project owner.
   - No billing account is strictly required for standard Google Drive API v3 read-only usage within free quota tiers, though Google Cloud project creation requires a Google account.
2. **API Enablement:**
   - Enable **Google Drive API** (`drive.googleapis.com`) in the project's **APIs & Services -> Library**.
   - No other Google Cloud APIs (no Admin SDK, no Cloud Storage, no IAM Admin) are required for Drive streaming.
3. **Service Account Creation:**
   - Create one dedicated Service Account (e.g., `ox-digital-drive-reader`).
   - Grant **zero** Google Cloud IAM project roles (no Project Viewer, no Editor, no Owner) — Drive file access is governed exclusively by Google Drive sharing permissions, not GCP IAM roles.
   - Identify the generated Service Account email: `<name>@<project-id>.iam.gserviceaccount.com`.
4. **Key Management Approach:**
   - **Local Development:** Generate one JSON key for the Service Account, store it **outside the Git repository** (e.g., `C:\Users\<Owner>\.ox-digital-secrets\drive-reader.json` with NTFS user-only ACLs) or pass `GOOGLE_DRIVE_CLIENT_EMAIL` + `GOOGLE_DRIVE_PRIVATE_KEY` in untracked `services/course-service/.env`.
   - **Future Production (Recommendation):** Prefer a managed secret store (e.g., Railway/Render/Cloud Run secret env vars) or Workload Identity Federation if running on GCP; rotate keys on a regular schedule and immediately on suspected compromise.

---

## 3. Sharing & Google Workspace Limitations (Assumptions vs Verified Behavior)

- **Ordinary Folder Sharing (Verified Platform Capability):** Because `googleDriveStream.service.ts` authenticates directly as the Service Account (`iss: client_email`, no `sub`), sharing a private Google Drive folder with the Service Account email as **Viewer** grants read-only access to the folder and its nested video files without Domain-Wide Delegation.
- **Personal Google Accounts (`@gmail.com`) vs Google Workspace:**
  - *Assumption to Verify During Owner Setup:* In **Google Workspace** organizations, an administrator may enforce policies that restrict external sharing or block sharing with external Service Account emails (`@*.iam.gserviceaccount.com`). If external sharing is blocked by Workspace policy, the Service Account must be created in a GCP project within the same Workspace organization (or allowlisted by the Workspace admin).
  - In **Personal Google Accounts**, ordinary folder sharing with a Service Account email (`Viewer`) works directly; however, Service Accounts have **0 GB personal Drive storage quota** (irrelevant here because the platform only *reads* owner-hosted videos and never uploads/writes to Drive).
  - For **Google Workspace Shared Drives**, the Service Account must be added as a **Viewer** member of the Shared Drive (or specific folder inside it); `supportsAllDrives=true` is already implemented in `googleDriveStream.service.ts`.
