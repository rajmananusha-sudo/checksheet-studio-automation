# Civil Checksheet Studio — Open Automation & AI Edition

Open-access, zero-cost field checksheet application for **Web, Android, and iOS** with **Final Checksheet Submission** on every checksheet, strict **`UG-` Auto-Mail PDF** dispatch, **AI QA tools**, **Central Computer Storage**, and a downloadable **Android `.apk`**.

## Key Features

1. **Open Access — Zero Login, Zero Mobile Number, Zero OTP**:
   - Anyone can install and open the app immediately on Web, Android (`.apk` or Chrome PWA), or iOS (Safari Home Screen) without registration, phone numbers, or OTP barriers.
   - **Admin Settings** (Email/SMTP, Outbox, Storage Stats, Gemini API key) remain protected by a simple **Admin PIN** (default `2026`).

2. **Top-Panel `Final Checksheet Submission` Tab & `UG-` Auto-Mail PDF**:
   - Placed on the top panel of every checksheet.
   - **Only when Indus ID starts with `UG-`** does Final Submission generate the official PDF report and auto-mail it from `raj.man.anusha@gmail.com` to `rajendra.singh1@industowers.com` and `qesh.uganda@industowers.com`.
   - Non-`UG-` Indus IDs hide and disable the Final Submit option.

3. **Central Computer Storage (`server-storage/`)**:
   - All drafts, geo-tagged photos, and final PDFs from any user sync automatically to this computer's disk storage.

4. **AI QA Tools**:
   - AI Readiness Score & Executive Summary, AI Snag & Corrective Action Plan (CAPA) with one-click **AI Suggest Remark**, AI GPS Geofence (>2 km photo spread warning), Voice Note + **AI Polish**, and Gemini Vision **AI Inspect** on photos.

## Quick Start

```bash
npm install
npm start
```
Open `http://localhost:4180` (or `http://<YOUR-LAN-IP>:4180` on Wi-Fi, or expose via `cloudflared tunnel --url http://localhost:4180` for `https://` mobile access).

## Android `.apk` Build

GitHub Actions (`.github/workflows/build-apk.yml`) automatically builds `Civil-Checksheet-Studio.apk` from `android-app/` whenever `android-app/` is updated.
