# Phase 2.5.1 — Least-Privilege Google Drive Access Design

## 1. Recommended Access Model (Strict Least Privilege)

1. **Folder-Scoped Sharing Only:**
   - Create or designate **one** dedicated top-level folder in Google Drive (e.g., `OX-DIGITAL-Platform-Videos`) containing only approved instructional videos for the platform.
   - Share **only** that folder with the Service Account email (`<name>@<project-id>.iam.gserviceaccount.com`).
2. **Viewer (Read-Only) Permission Only:**
   - Assign the **Viewer** role exclusively.
   - **Never** grant Editor, Content Manager, Manager, or Owner permissions.
   - Combined with the backend's hardcoded `https://www.googleapis.com/auth/drive.readonly` scope, this provides two independent read-only enforcement layers (OAuth scope + Drive ACL).
3. **Strictly Private ("Restricted") Sharing:**
   - Keep "General access" set to **Restricted** ("Only people with access can open with the link").
   - **Never** enable "Anyone with the link" or public indexing.
4. **No Broad Account or Organization Access:**
   - Do **not** share the owner's entire Google Drive, unrelated personal folders, or administrative documents.
   - Do **not** enable Domain-Wide Delegation.

---

## 2. Coverage of Existing Videos & Nested Folders

- **Nested Subfolders (Inherited Permissions):** In Google Drive, sharing a parent folder with the Service Account as **Viewer** automatically inherits read-only access to all nested subfolders (e.g., `Grade-1/`, `Grade-2/`, `Homework-Solutions/`) and all video files inside them, unless a child file explicitly breaks permission inheritance.
- **Pre-Existing Videos Outside the Folder:** Any existing lesson video stored *outside* the shared folder will return `HTTP 404` (`DRIVE_FILE_NOT_FOUND`) or `HTTP 403` (`DRIVE_PERMISSION_DENIED`) from the Drive API until it is either:
  - Moved into the designated shared folder (preserves its existing Google Drive file ID — **no database URL rewrite required**), or
  - Individually shared with the Service Account email as **Viewer**.
  *(Note: Moving a file between folders in the same My Drive keeps its Drive file ID unchanged; copying creates a new ID and should be avoided.)*

---

## 3. Personal Google Account vs Google Workspace Considerations

| Account Type | Folder Sharing with Service Account | Key Limitations & Notes |
|---|---|---|
| **Personal Google Account (`@gmail.com`)** | Supported directly via "Share -> Add people -> `<sa>@<project>.iam.gserviceaccount.com` -> Viewer" (uncheck "Notify people"). | Keep General Access = **Restricted**. Service Account has 0 GB storage quota (no impact since backend is read-only). |
| **Google Workspace (My Drive)** | Supported via standard folder share if Workspace sharing policy allows external accounts (or if GCP project is inside the same Workspace org). | Workspace admins may block sharing with external `@*.iam.gserviceaccount.com` addresses; if blocked, create the GCP project under the same Workspace organization or allowlist the Service Account. |
| **Google Workspace Shared Drive** | Add Service Account as **Viewer** member of the Shared Drive (or specific folder). | `googleDriveStream.service.ts` already passes `supportsAllDrives=true` on metadata and media endpoints. |
