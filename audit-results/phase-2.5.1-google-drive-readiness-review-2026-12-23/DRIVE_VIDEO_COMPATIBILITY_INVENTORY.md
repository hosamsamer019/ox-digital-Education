# Phase 2.5.1 — Google Drive Video Compatibility & Inventory Assessment

## 1. Local Disposable Database Verification Status

- **Approved Target:** `127.0.0.1:5435` / database `ox_digital_disposable_verify`
- **Reachability Check:** `TCP 127.0.0.1:5435` -> **`PG_5435_REACHABLE=False`** (and `course-service` on `127.0.0.1:4004` -> `NOT_RUNNING_OR_UNREACHABLE`).
- **Action Taken (Per Section 7 Stop Rule):** Because the approved local disposable database was not running and its identity could not be verified, **no database connection was attempted**, no other database was contacted, and live enumeration of stored Drive-linked lessons was **NOT PERFORMED** in this phase.
- **Limitation Documented:** Exact count of Drive-linked lessons and live verification of stored URLs in `ox_digital_disposable_verify` must be executed at the start of the separately authorized configuration phase once the local disposable database is running.

---

## 2. Static Drive URL Format Compatibility Matrix (`videoProvider.service.ts`)

Based on `classifyVideoSource()` (`services/course-service/src/services/videoProvider.service.ts:18, 57-90`):

| Drive URL Format | Example Pattern (Redacted) | File or Folder? | File ID Extracted? | Compatible with `/stream`? |
|---|---|---|---|---|
| Standard Drive File View | `https://drive.google.com/file/d/<FILE_ID>/view` | File | **Yes** (`^[A-Za-z0-9_-]{10,128}$`) | **YES** |
| Standard Drive File Preview / Edit | `https://drive.google.com/file/d/<FILE_ID>/preview` | File | **Yes** | **YES** |
| Multi-Account Drive File Path | `https://drive.google.com/file/u/0/d/<FILE_ID>/view` | File | **Yes** (added in Phase 2.4.2) | **YES** |
| Legacy Open Query URL | `https://drive.google.com/open?id=<FILE_ID>` | File | **Yes** | **YES** |
| Direct Download Query URL | `https://drive.google.com/uc?id=<FILE_ID>&export=download` | File | **Yes** | **YES** |
| Docs Host File URL | `https://docs.google.com/file/d/<FILE_ID>/view` | File | **Yes** | **YES** |
| **Drive Folder URL** | `https://drive.google.com/drive/folders/<FOLDER_ID>` | **Folder** | **No** (`INVALID_DRIVE_FILE_ID`) | **NO (Rejected — must link individual video file)** |
| **Cleartext HTTP / Non-Standard Port / Embedded Creds** | `http://drive.google.com/...` | File | **No** (`UNSUPPORTED_PROTOCOL` / `UNSUPPORTED_PORT` / `EMBEDDED_CREDENTIALS_NOT_ALLOWED`) | **NO (Rejected for security)** |
| **Google Docs / Slides / Sheets Native MIME** | `application/vnd.google-apps.*` | Non-video | ID extracted, then rejected by `validateDriveVideoMimeType()` (`415`) | **NO (Rejected — video MIME only)** |

---

## 3. Approved Streamable Video MIME Types

`googleDriveStream.service.ts:17-25` accepts:
- `video/mp4`
- `video/webm`
- `video/ogg`
- `video/quicktime` (`.mov`)
- `video/x-matroska` (`.mkv`)
- `video/mp2t` (`.ts`)
- `application/octet-stream` (mapped to `video/mp4`; served with `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'none'; sandbox`).

Any HTML, SVG, JavaScript, PDF, or Google Workspace document MIME type is rejected with `HTTP 415 DRIVE_UNSUPPORTED_MEDIA_TYPE`.
