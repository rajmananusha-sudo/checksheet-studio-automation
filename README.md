# Civil Checksheet Studio — Automation & AI Edition

Built from `rajmananusha-sudo/Newbuild-checksheet-studio` as a separate full-stack application with Admin-managed Mobile OTP Login, a Final Checksheet Submission tab on every checksheet, `UG-` Auto-Mail PDF dispatch, and AI QA features.

## Quick Start

1. Install dependencies (already installed if running locally):
   ```bash
   npm install
   ```
2. Optional: copy `.env.example` to `.env` and fill in your SMTP, SMS OTP, and Gemini API credentials (or configure them directly inside the **Admin & Users** UI tab after signing in).
3. Start the server:
   ```bash
   npm start
   ```
4. Open `http://localhost:4180` in your browser.

## Key Features Added

1. **Admin-Provisioned Mobile OTP Login (`lib/auth.js`, `automation.js`)**:
   - Only users created by the Admin (`admin`) can access the app.
   - Users enter their registered Username or Mobile Number, receive a 6-digit OTP on their mobile number, and sign in.
   - Default Admin bootstrap login: Username `admin`, PIN `2026` (change immediately in **Admin & Users**).
   - Supports **Africa's Talking** (Uganda `+256`), **Twilio**, **Custom SMS Webhook**, and **Demo Sandbox Mode** (displays OTP on screen when no live SMS gateway is configured yet).

2. **Final Checksheet Submission Tab on Every Checksheet (`app.js`, `index.html`)**:
   - Every checksheet has two clear tabs: **1. Checksheet & Photos** and **2. Final Checksheet Submission**.
   - Submitting generates an official multi-page PDF report (`lib/pdf.js`) with site metadata, AI executive summary, snag CAPA plan, all checkpoints, and geo-tagged photos.

3. **Strict `UG-` Auto-Mail PDF Automation (`lib/mailer.js`)**:
   - **Only when Indus ID starts with `UG-`** (case-insensitive) does the system auto-email the PDF report attachment to:
     - `rajendra.singh1@industowers.com`
     - `qesh.uganda@industowers.com`
   - Non-`UG-` Indus IDs still generate and download the PDF locally while skipping auto-email.
   - Configure SMTP credentials (e.g., Gmail App Password) in **Admin & Users**, or use `extras/google-apps-script-mail.gs`.

4. **AI QA Features (`lib/ai.js`, `automation.js`)**:
   - **AI Pre-Submission Readiness Audit & Executive Summary** (offline instant scoring + optional `gemini-4-hydrogen` enhancement).
   - **AI Snag & Corrective Action Plan (CAPA)** auto-extracted from `Not OK` / `Defect` / `Fail` / `No` items.
   - **AI Photo Inspection (Gemini Vision)** button on uploaded photos to verify PPE, workmanship, and suggest remarks.
   - **Voice-to-Remark Dictation + AI Remark Polisher** on every checkpoint.

## Running on Web, Android, and iOS ($0 Cost)

- **Web (Desktop & Mobile Browser):** Run `npm start` locally (`http://localhost:4180`) or deploy for **$0/month** to **Render Free Tier** using the included `render.yaml` (connect your GitHub repo on [render.com](https://render.com) -> New Web Service -> Free plan).
- **Android App Install (No Play Store fee):** Open the app URL in **Chrome** on Android and tap **Install App** in the top bar (or Chrome menu -> *Add to Home screen*). Installs as a full-screen standalone Android app with offline support and GPS camera capture.
- **iOS App Install (No App Store fee):** Open the app URL in **Safari** on iPhone/iPad, tap **Install App** (or the **Share** button -> **Add to Home Screen**). Uses `icon-180.png` and `apple-mobile-web-app-capable` for a native full-screen app experience.
- **Zero-Cost Login & Email:**
  - Leave SMS Provider on **No-Cost Instant OTP** (or switch User Login Mode to **Easy 1-Tap Login** in **Admin & Users**) for **$0 SMS cost**.
  - Default sender email is pre-set to `raj.man.anusha@gmail.com` — simply enter a free **Gmail App Password** (or deploy the free `extras/google-apps-script-mail.gs`) in **Admin & Users**.

## Building the Android `.apk` in the Cloud ($0, No Local Android SDK Needed)

The `android-app/` folder contains a complete Kotlin Android WebView wrapper with:
- First-launch **Server URL Setup** (plus a **Server URL** button in the top bar to switch between local Wi-Fi `http://10.87.108.24:4180` and any remote `https://` Cloudflare/Render URL).
- Full runtime permissions and handlers for **Camera capture**, **GPS Geolocation**, and **PDF / Excel file downloads** to Android `Downloads`.

To generate the installable `Civil-Checksheet-Studio.apk` in the cloud for free:
1. Create a new GitHub repository for this project folder (`C:\Users\HP\.gemini\antigravity\scratch\checksheet-studio-automation`) and push to `main`.
2. Open your repository on GitHub → **Actions** tab → **Build Android APK** → click **Run workflow** (or it runs automatically on push).
3. Download the **`Civil-Checksheet-Studio-APK`** zip artifact containing `Civil-Checksheet-Studio.apk` and install it on any Android phone.
