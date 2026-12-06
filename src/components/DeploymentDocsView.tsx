import React from 'react';
import { BookOpen, Cloud, Database, Smartphone, Terminal } from 'lucide-react';

export const DeploymentDocsView: React.FC = () => {
  return (
    <div className="space-y-6 max-w-4xl">
      <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-2">
        <div className="flex items-center gap-2.5">
          <BookOpen className="w-5 h-5 text-cyan-400" />
          <h2 className="text-base font-semibold text-white">
            Setup, Deployment, Firebase &amp; Android APK Guide
          </h2>
        </div>
        <p className="text-xs text-slate-400">
          Complete reference for running WiFi Control Pro on local LAN networks, cloud hosting, PWA installability, and Capacitor Android builds.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Terminal className="w-4 h-4 text-cyan-400" />
            1. Local LAN &amp; Server Setup
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            To connect to physical LAN routers (192.168.x.x), run the Node.js + Express backend on the same LAN or over a site-to-site VPN (e.g., WireGuard):
          </p>
          <pre className="rounded-lg bg-[#060D1A] border border-[#162844] p-3 text-xs font-mono text-cyan-200 overflow-x-auto">
{`npm install
npm run dev
# Express + Vite serves on port 3000`}
          </pre>
        </div>

        <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Cloud className="w-4 h-4 text-blue-400" />
            2. Production Deployment
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Build the frontend bundle (including PWA service worker) and start the Express API server:
          </p>
          <pre className="rounded-lg bg-[#060D1A] border border-[#162844] p-3 text-xs font-mono text-cyan-200 overflow-x-auto">
{`npm run build
ROUTER_VAULT_SECRET="32-byte-secret" \\
  NODE_ENV=production node server.ts`}
          </pre>
        </div>

        <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Smartphone className="w-4 h-4 text-emerald-400" />
            3. Android APK Build (Capacitor)
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            WiFi Control Pro includes <code>capacitor.config.ts</code> and NPM scripts for APK packaging via Android Studio or Gradle:
          </p>
          <pre className="rounded-lg bg-[#060D1A] border border-[#162844] p-3 text-xs font-mono text-cyan-200 overflow-x-auto">
{`npx cap add android
npm run android:sync
cd android && ./gradlew assembleDebug
# APK: android/app/build/outputs/apk/debug/app-debug.apk`}
          </pre>
        </div>

        <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Database className="w-4 h-4 text-cyan-400" />
            4. Firebase Configuration &amp; Isolation
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Firebase Authentication (Google Sign-In) and Firestore store user profiles, non-secret router profiles, login history, activity logs, and diagnostics. Router passwords never leave the AES-256-GCM backend session vault, and Firestore rules isolate <code>/routers/{'{routerId}'}</code> strictly to <code>ownerUid</code>.
          </p>
        </div>
      </div>
    </div>
  );
};
