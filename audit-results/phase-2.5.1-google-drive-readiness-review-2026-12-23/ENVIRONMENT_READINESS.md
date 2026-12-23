# Phase 2.5.1 — Environment Configuration Readiness

Strictly read-only presence/absence inspection. **No environment variable values were read, logged, or printed, and no `.env` files were created or modified.**

---

## 1. Current Environment Variable Presence

| Target | Expected Google Drive Keys Found | Details |
|---|---|---|
| `.env` (workspace root) | **`0`** | Exists (`True`), zero `GOOGLE*`/`DRIVE*` keys present. |
| `services/course-service/.env` | **`0`** | Exists (`True`), zero `GOOGLE*`/`DRIVE*` keys present. |
| `.env.example` (workspace root) | **`0`** | Exists (`True`), zero `GOOGLE*`/`DRIVE*` keys documented yet. |
| `services/course-service/.env.example` | N/A | Does not exist (`False`). |
| Current Process Environment | **`0 / 5`** | `GOOGLE_DRIVE_SERVICE_ACCOUNT_FILE=False`, `GOOGLE_APPLICATION_CREDENTIALS=False`, `GOOGLE_DRIVE_CLIENT_EMAIL=False`, `GOOGLE_DRIVE_PRIVATE_KEY=False`, `GOOGLE_DRIVE_SERVICE_ACCOUNT_JSON=False`. |

---

## 2. Supported Environment Variables & Precedence Order

From `services/course-service/src/services/googleDriveStream.service.ts:66-113`, `course-service` supports **4 environment variables** across **3 methods**, evaluated in strict top-down precedence:

| Priority | Method | Environment Variable(s) | Recommended Use Case |
|---|---|---|---|
| **1 (Highest)** | Inline JSON | `GOOGLE_DRIVE_SERVICE_ACCOUNT_JSON` | Managed cloud secret stores (single secret value). |
| **2a** | Key File Path (Primary) | `GOOGLE_DRIVE_SERVICE_ACCOUNT_FILE` | Local development (path pointing strictly **outside** the Git repo or inside `secrets/`). |
| **2b** | Key File Path (Fallback) | `GOOGLE_APPLICATION_CREDENTIALS` | Standard Google Cloud SDK convention fallback if `GOOGLE_DRIVE_SERVICE_ACCOUNT_FILE` is unset. |
| **3 (Lowest)** | Split Email + PEM Key | `GOOGLE_DRIVE_CLIENT_EMAIL` + `GOOGLE_DRIVE_PRIVATE_KEY` | Deployment platforms that prefer individual key/value secrets (escapes `\n` automatically via `.replace(/\\n/g, '\n')`). |

### Ambiguity & Validation Assessment
- **Multiple-Method Precedence:** Configure **exactly ONE** method in `services/course-service/.env`. Configuring more than one method can cause silent precedence shadowing (e.g., an inline JSON overrides a file path).
- **File Path Validation:** `keyFilePath` comes strictly from server-side environment variables (never user input), but `loadDriveServiceAccountCredentials()` checks only `fs.existsSync(keyFilePath)` and `JSON.parse(fs.readFileSync(...))` without checking `stat.isFile()`, `.json` extension, or directory containment. Owners must supply an exact absolute path to a user-readable JSON key file.
- **Startup & Missing-Credential Behavior:** `course-service` starts normally without Drive credentials (non-Drive features such as YouTube and local video continue working), and any Drive `/stream` request **fails closed** with `HTTP 503 DRIVE_API_NOT_CONFIGURED`.
- **Error Log Secret Safety:** `googleDriveStream.service.ts` never logs `private_key`, `client_email`, JWT assertions, or OAuth tokens.

---

## 3. Git & `.gitignore` Protection Audit

- **Tracked Sensitive Files Check (`git ls-files`):** **0** `.env`, `credentials.json`, `.pem`, or `.key` files are tracked in Git (only `.env*.example` templates are tracked).
- **`.gitignore` Coverage:**
  - Covered: `.env`, `.env.*` (except `*.example`), `secrets/`, `*.pem`, `*.key`, `credentials.json`, `secret.json`, `token.json`.
  - **Gap Identified (Medium):** Google Cloud Console downloads Service Account JSON keys with default filenames like `<project-id>-<12-hex-chars>.json`. These are **NOT** matched by `.gitignore` if saved outside `secrets/`.
  - **Mandatory Operational Control:** Store any downloaded JSON key file **outside the Git workspace** (e.g., `C:\Users\<Owner>\.ox-digital-secrets\drive-reader.json`) or strictly inside the gitignored `secrets/` directory, and verify `git status` shows zero untracked `.json` files.
