# BBTalk — Your Private Microblog & Notes

<p align="center">
  <strong>Open-source, self-hosted personal microblog built around Privacy Blur Lock &amp; Locked Quick-Compose</strong><br />
  Official Web, iOS (App Store), Windows (Microsoft Store) &amp; Android clients · One-line Docker deploy · Local ↔ S3 migration
</p>

<p align="center">
  <a href="../README.md">简体中文</a> | <strong>English</strong> ·
  <a href="https://bbtalk.space/en">Website</a> ·
  <a href="https://bbtalk.space/deploy">Deploy Guide</a> ·
  <a href="https://apps.apple.com/app/id6762428762">App Store</a> ·
  <a href="https://apps.microsoft.com/detail/9P3PX3SNG1LF">Microsoft Store</a> ·
  <a href="https://github.com/cone387/BBTalk/releases">Releases</a>
</p>

## 🔒 Signature Feature: Privacy Blur Lock + Locked Quick-Compose

Writing private thoughts at an open desk, cafe, or commute shouldn't expose your entire timeline—and traditional lock screens break flow every time you want to jot down one sentence.

- **Zero-Leak Auto Blur**: Automatically blurs all visible entries after configurable inactivity (`1–60` minutes, default 5 minutes) and keeps the screen locked even across browser reloads.
- **Post Without Unlocking**: Type and publish new fleeting notes directly from the locked composer without uncovering past records.
- **Cross-Platform Privacy**: Face ID / biometric unlock on native iOS & Android, global-hotkey quick-capture window on Windows, and server-side access checks for private notes and attachments.

## 📸 Screenshots

| Web Workspace | Windows Quick Compose | iOS Native App |
| :---: | :---: | :---: |
| <img src="../frontend/src/assets/product/workspace.png" alt="BBTalk Web Workspace" width="420" /> | <img src="../frontend/src/assets/product/desktop-compose.png" alt="BBTalk Windows Desktop Quick Compose" width="320" /> | <img src="../frontend/src/assets/product/ios-home.png" alt="BBTalk iOS App" width="170" /> |

### Privacy Blur Lock & Locked Quick-Compose (5s Demo)

<p align="center">
  <img src="../frontend/src/assets/product/promo-privacy-lock.gif" alt="BBTalk privacy blur lock and locked quick-compose demo" width="720" />
</p>

> Excerpted from the [21-second product film](https://bbtalk.space/#demo) (countdown lock → Face ID / passcode screen → locked quick-compose → privacy settings). To regenerate the GIF and a 9:16 vertical export, see [`scripts/build-promo-derivatives.py`](../scripts/build-promo-derivatives.py).

## ✨ Key Highlights

- **Official 4-Platform Clients**:
  - **Web**: Desktop-first responsive workspace with Markdown, image/audio/video/file attachments (per-file retry), `#tag` colors & drag sorting, pinning, threaded comments, calendar heatmap, and IndexedDB local drafts.
  - **iOS** ([App Store](https://apps.apple.com/app/id6762428762)): Native UI, Face ID unlock, lock/home screen widgets, system Share Extension, audio recording, offline read cache, and outbox sync queue.
  - **Windows Desktop** ([Microsoft Store](https://apps.microsoft.com/detail/9P3PX3SNG1LF) / [Releases](https://github.com/cone387/BBTalk/releases/tag/desktop-stable)): System tray, global hotkey quick-capture window, screenshots/drag-and-drop attachments, and update checks.
  - **Android** ([APK Releases](https://github.com/cone387/BBTalk/releases/tag/android-stable)): Biometric unlock, audio recording, offline read cache, outbox retry queue, and calendar review.
- **True Data Ownership**:
  - Single-container Docker deployment supporting **SQLite** (default), **PostgreSQL**, and **MySQL**.
  - Built-in **Local ↔ S3-compatible storage migration**.
  - Full **JSON / ZIP (with attachments) export, validation, backup, and restore**, plus an in-app Runtime Status self-check page.
  - **Private by default**: Self-registration is disabled out of the box (`REGISTRATION_ENABLED=true` to enable), with built-in auth rate limiting and random initial admin credentials written to a file instead of logs.

## 🐳 Quick Start (Docker)

Launch a self-contained single container with one command:

```bash
docker run -d \
  --name bbtalk \
  --restart unless-stopped \
  -p 4010:4010 \
  -v bbtalk_data:/app/data \
  ghcr.io/cone387/bbtalk:latest
```

Open `http://localhost:4010`, then retrieve the generated initial admin credentials:

```bash
docker exec bbtalk cat /app/data/credentials/initial-admin.json
```

Or deploy via Docker Compose:

```bash
git clone https://github.com/cone387/BBTalk.git
cd BBTalk
cp .env.example .env   # optional: customize VITE_PRIVACY_TIMEOUT_MINUTES, DATABASE_URL, etc.
docker compose up -d
```

Set `CREATE_DEMO_USER=true` before first boot to initialize a sample account (`demo@example.com` / `demo123`) with 240 notes, 19 tags, 320 comments, and 18 sample attachments.

## Known Scope Boundaries

- **macOS**: Use the Web client for now (no standalone macOS package yet).
- **Web vs Mobile**: Web supports uploading & playing audio attachments (built-in audio recording and offline read/outbox queues live in the native mobile clients).
- **Drafts**: Unpublished drafts stay local to the current browser/device; published entries sync across all clients connected to your server.

## Further Documentation

- [Configuration Guide](configuration.md) · [Image Deployment & Upgrades](image-deployment.md) · [Backend Development](../backend/README.md) · [API Contract](fastapi-contract.md)

## License

Released under the [MIT License](../LICENSE).
