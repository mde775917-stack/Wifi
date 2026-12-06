# WiFi Control Pro — Setup, Deployment, Firebase & Android APK Guide

**Tagline:** One Dashboard. Multiple Routers. Smarter Network Control.

## 1. Local Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables (optional overrides in `.env`):
   - `ROUTER_VAULT_SECRET`: 32+ character secret key for AES-256-GCM encryption of active router sessions in backend memory (defaults to a cryptographically random runtime key).
3. Start development server (Express API + Vite SPA on port `3000`):
   ```bash
   npm run dev
   ```

> **Network Reachability Note:** To manage physical routers on a local LAN (`192.168.x.x`), run the Express backend on a host inside that LAN (such as a home server, Raspberry Pi, or workstation) or connect via an encrypted site-to-site VPN.

## 2. Production Web & PWA Deployment
1. Build the production frontend bundle and Workbox PWA service worker:
   ```bash
   npm run build
   ```
2. Start the production Express server:
   ```bash
   npm start
   ```
3. Serve behind HTTPS (Nginx, Caddy, or Cloud Run) so PWA installation and secure WebView contexts operate properly.

## 3. Firebase Configuration
- `firebase-applet-config.json` holds the Firebase Web SDK configuration (`projectId`, `firestoreDatabaseId`, `apiKey`, `authDomain`).
- `firestore.rules` enforces:
  - Strict owner isolation on `/routers/{routerId}` (application administrators do **not** gain access to user routers).
  - PII separation (`/users/{userId}/private/info`).
  - Immutable audit trails for `/loginHistory`, `/activityLogs`, and `/diagnostics`.
- To lint or redeploy rules:
  ```bash
  npx eslint firestore.rules
  ```

## 4. Android APK Build Instructions (Capacitor)
WiFi Control Pro ships with `capacitor.config.ts` (`com.wificontrolpro.app`) ready for Android packaging.

### Prerequisites
- Android Studio (SDK Platform 34+)
- Java JDK 17+
- Gradle

### Build Steps
1. Add the Android native project (first time only):
   ```bash
   npx cap add android
   ```
2. Build the web assets and sync into the Android project:
   ```bash
   npm run android:sync
   ```
3. Build a Debug APK via Gradle:
   ```bash
   cd android && ./gradlew assembleDebug
   ```
   Output APK: `android/app/build/outputs/apk/debug/app-debug.apk`
4. Or open in Android Studio to sign and export a Release APK/AAB:
   ```bash
   npm run android:open
   ```
