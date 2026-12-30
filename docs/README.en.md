# BBTalk — Your Private Microblog & Notes

<p align="center">
  <strong>Open-source, privacy-first, self-hosted personal microblog &amp; fleeting notes</strong><br />
  Official Web, Windows (Microsoft Store), Android &amp; iOS clients · Privacy blur lock with locked quick-compose · One-line Docker deploy
</p>

<p align="center">
  <a href="../README.md">简体中文</a> | <strong>English</strong> ·
  <a href="https://bbtalk.space">Website</a> ·
  <a href="https://bbtalk.space/about">Product Overview</a> ·
  <a href="https://apps.apple.com/app/id6762428762">App Store</a> ·
  <a href="https://apps.microsoft.com/detail/9P3PX3SNG1LF">Microsoft Store</a> ·
  <a href="https://github.com/cone387/BBTalk/releases">Releases</a>
</p>

## Screenshots

| Web Workspace | Windows Quick Compose | iOS Native App |
| :---: | :---: | :---: |
| <img src="../frontend/src/assets/product/workspace.png" alt="BBTalk Web Workspace" width="420" /> | <img src="../frontend/src/assets/product/desktop-compose.png" alt="BBTalk Windows Desktop Quick Compose" width="320" /> | <img src="../frontend/src/assets/product/ios-home.png" alt="BBTalk iOS App" width="170" /> |

### Privacy Blur Lock & Locked Quick-Compose (5s Demo)

<p align="center">
  <img src="../frontend/src/assets/product/promo-privacy-lock.gif" alt="BBTalk privacy blur lock and locked quick-compose demo" width="720" />
</p>

> Excerpted from the [21-second product film](https://bbtalk.space/about#demo) (countdown lock → Face ID / passcode screen → locked quick-compose → privacy settings). To regenerate the GIF and a 9:16 vertical export, see [`scripts/build-promo-derivatives.py`](../scripts/build-promo-derivatives.py).

## Key Highlights

- **Privacy Blur Lock + Locked Quick-Compose**: Automatically blurs your feed after configurable inactivity (1–60 minutes) and stays locked across reloads—while still letting you type and publish new thoughts directly without exposing existing notes. Native mobile clients also support biometric unlock.
- **Official Multi-Platform Clients**:
  - **Web** (`frontend/`, React 18 + TypeScript + Vite + Tailwind CSS): Responsive desktop-first workspace with IndexedDB persistent local drafts.
  - **Windows Desktop** (`desktop/`, Electron, available on [Microsoft Store](https://apps.microsoft.com/detail/9P3PX3SNG1LF)): System tray, global hotkey quick-capture window, screenshots/drag-and-drop attachments, and update checks.
  - **Android** (`mobile/`, Expo / React Native): Automated APK releases via GitHub Actions, offline read cache, outbox retry queue, audio recording, and calendar review.
  - **iOS** (`mobile/`, available on the [App Store](https://apps.apple.com/app/id6762428762)): Native UI, Face ID unlock, lock/home screen widgets, and system Share Extension.
  - **macOS**: Use the Web client for now (no native macOS desktop package yet).
- **Rich Personal Capture**: Native Markdown, image/audio/video/file attachments with per-attachment retry, `#tag` auto-creation with custom colors and drag sorting, pinning, threaded follow-up comments, public/private visibility, undo delete, edit conflict warnings, calendar heatmap, and cross-device random reminders.
- **True Data Ownership**:
  - Single-container Docker deployment supporting **SQLite** (default), **PostgreSQL**, and **MySQL**.
  - **Local ↔ S3-compatible storage migration** built in.
  - **Full JSON / ZIP (with attachments) export, validation, backup, and restore**, plus an in-app Runtime Status self-check page.
  - Self-registration is **disabled by default** (`REGISTRATION_ENABLED=true` to enable), with built-in auth rate limiting and random initial admin credentials written to a credential file rather than logs.

## Quick Start (Docker)

Launch a self-contained single container (frontend + FastAPI backend + Nginx) with one command:

```bash
docker run -d \
  --name bbtalk \
  -p 4010:4010 \
  -v bbtalk_data:/app/data \
  ghcr.io/cone387/bbtalk:latest
```

Open `http://localhost:4010`. Retrieve the generated initial admin credentials from the container:

```bash
docker exec bbtalk cat /app/data/credentials/initial-admin.json
```

Or deploy via Docker Compose:

```bash
git clone https://github.com/cone387/BBTalk.git
cd BBTalk
cp .env.example .env   # optional: customize port, DATABASE_URL, ADMIN_EMAIL, etc.
docker compose up -d
```

To initialize a rich demo account (`demo@example.com` / `demo123` with 240 notes, 19 tags, 320 comments, and 18 sample attachments), set `CREATE_DEMO_USER=true` in `.env` before first boot.

## Tech Stack

- **Backend**: Python 3.13 + `uv`, FastAPI, Pydantic, SQLAlchemy 2, Alembic, SQLAdmin, boto3 (S3)
- **Web**: React 18, TypeScript, Vite, Redux Toolkit, Tailwind CSS
- **Desktop**: Electron (Windows NSIS & Microsoft Store AppX)
- **Mobile**: React Native / Expo (iOS & Android)

## Known Scope Boundaries

- Web does not include built-in audio recording (uploading & playing audio attachments is supported; recording is available in the native mobile clients).
- Web does not provide PWA offline mode (IndexedDB keeps unfinished drafts; full offline read cache & pending outbox queue live in the native mobile app).
- Unpublished drafts stay local to the current browser/device; published entries sync across all clients connected to your server.

## License

Released under the [MIT License](../LICENSE).
