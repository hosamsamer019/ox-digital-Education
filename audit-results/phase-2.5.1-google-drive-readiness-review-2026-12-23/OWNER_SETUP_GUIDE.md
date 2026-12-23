# Phase 2.5.1 — Owner Setup Guide (Google Cloud Service Account & Private Drive Sharing)

> [!CAUTION]
> **NEVER paste private keys, Service Account JSON files, or OAuth tokens into chat, Antigravity prompts, issue trackers, or Git commits.**
> **NEVER set Google Drive video files or folders to "Anyone with the link" or public access.**

Follow these steps **only when you are ready** to proceed to a separately authorized configuration phase.

---

## Step 1 — Create or Select a Google Cloud Project
1. Sign in to [Google Cloud Console](https://console.cloud.google.com/).
2. Create a dedicated project (e.g., `ox-digital-media-streaming`) or select an existing project owned by you.

## Step 2 — Enable Only the Google Drive API
1. Go to **APIs & Services -> Library**.
2. Search for **Google Drive API** and click **Enable**.
3. Do **not** enable Admin SDK or any unnecessary APIs.

## Step 3 — Create a Least-Privilege Service Account
1. Go to **IAM & Admin -> Service Accounts -> Create Service Account**.
2. Enter a clear name (e.g., `ox-digital-drive-reader`) and click **Create and Continue**.
3. **Grant this service account access to project:** Leave **EMPTY** (assign **zero** GCP IAM roles) and click **Continue -> Done**.
4. **Do NOT enable Domain-Wide Delegation.**
5. Copy the generated Service Account email (looks like `ox-digital-drive-reader@<your-project-id>.iam.gserviceaccount.com`).

## Step 4 — Generate and Safely Store One JSON Key
1. Click the new Service Account -> **Keys** tab -> **Add Key -> Create new key -> JSON -> Create**.
2. Move the downloaded JSON file immediately to a secure directory **OUTSIDE** the Git repository, for example:
   `C:\Users\<YourWindowsUsername>\.ox-digital-secrets\ox-digital-drive-reader.json`
3. Verify the file is **NOT** inside `D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB` (or if stored locally for dev, place it strictly inside the gitignored `secrets/` directory).

## Step 5 — Share Only the Designated Private Video Folder (Viewer Only)
1. In Google Drive, open the single folder containing your platform's instructional videos (e.g., `OX-DIGITAL-Platform-Videos`).
2. Right-click the folder -> **Share -> Share**.
3. Under **General access**, confirm it is set to **Restricted** ("Only people with access can open with the link").
4. In **Add people and groups**, paste the Service Account email (`ox-digital-drive-reader@<your-project-id>.iam.gserviceaccount.com`).
5. Set the role strictly to **Viewer** (read-only).
6. Uncheck **Notify people** and click **Share**.
7. *(Optional)* To test with a single video first, share only one private test `.mp4` file (or a dedicated `OX-DIGITAL-Test-Video` folder) with the Service Account as **Viewer**.

## Step 6 — Configure Local Environment (During the Separately Authorized Phase)
In the untracked local file `D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB\services\course-service\.env`, add **exactly ONE** of the following (recommended: file path outside the repo):

```env
GOOGLE_DRIVE_SERVICE_ACCOUNT_FILE=C:\Users\<YourWindowsUsername>\.ox-digital-secrets\ox-digital-drive-reader.json
```

*(For future cloud deployment, prefer setting `GOOGLE_DRIVE_SERVICE_ACCOUNT_JSON` or `GOOGLE_DRIVE_CLIENT_EMAIL` + `GOOGLE_DRIVE_PRIVATE_KEY` in the hosting provider's encrypted secret manager.)*

## Step 7 — Verify Credentials Remain Outside Git
Run in the workspace root:
```powershell
git status --short --untracked-files=all
```
Confirm that **no** `.env` file and **no** Service Account `.json` file appears in Git status.

## Step 8 — How to Revoke Access Immediately (If Ever Needed)
- **Revoke Drive access instantly:** Remove the Service Account email from the shared Google Drive folder's Share settings (takes effect immediately; `course-service` will fail closed with `403`/`502 DRIVE_PERMISSION_DENIED`).
- **Revoke compromised key instantly:** In Google Cloud Console -> **IAM & Admin -> Service Accounts -> Keys**, delete the compromised JSON key (or disable/delete the Service Account).
