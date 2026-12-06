import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Flame,
  GlobeLock,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  UNSUPPORTED_FEATURE_MESSAGE,
  type RouterCapabilities,
  type SecurityAudit,
} from '../types/router';
import { UnsupportedNotice } from './UnsupportedNotice';

interface SecurityViewProps {
  security: SecurityAudit | null;
  capabilities: RouterCapabilities;
  onChangeRouterPassword: (newPassword: string) => Promise<{ success: boolean; message: string }>;
  onRebootRouter: () => Promise<{ success: boolean; message: string }>;
}

export const SecurityView: React.FC<SecurityViewProps> = ({
  security,
  capabilities,
  onChangeRouterPassword,
  onRebootRouter,
}) => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdFeedback, setPwdFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [rebootModalOpen, setRebootModalOpen] = useState(false);
  const [rebootStatus, setRebootStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdFeedback(null);
    if (!capabilities.supportsAdminPasswordChange) {
      setPwdFeedback({ ok: false, text: UNSUPPORTED_FEATURE_MESSAGE });
      return;
    }
    if (newPassword.length < 10) {
      setPwdFeedback({ ok: false, text: 'Use at least 10 characters for router admin passwords.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdFeedback({ ok: false, text: 'Passwords do not match.' });
      return;
    }
    setBusy(true);
    try {
      const res = await onChangeRouterPassword(newPassword);
      setPwdFeedback({ ok: res.success, text: res.message });
      if (res.success) {
        setNewPassword('');
        setConfirmPassword('');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReboot = async () => {
    setBusy(true);
    try {
      const res = await onRebootRouter();
      setRebootStatus(res.message);
    } finally {
      setBusy(false);
      setRebootModalOpen(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Audit Overview Grid */}
      {security ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>SPI Firewall</span>
              <Flame className="w-4 h-4 text-cyan-400" />
            </div>
            <div className="text-lg font-semibold text-white">
              {security.firewallEnabled === null
                ? 'Unknown'
                : security.firewallEnabled
                  ? 'Active & Enforcing'
                  : 'Disabled'}
            </div>
            <div className="text-xs text-slate-400">
              UPnP: {security.upnpEnabled ? 'Enabled (Review)' : 'Disabled'}
            </div>
          </div>

          <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>WAN Remote Admin</span>
              <GlobeLock className="w-4 h-4 text-blue-400" />
            </div>
            <div
              className={`text-lg font-semibold ${
                security.remoteManagementEnabled ? 'text-rose-400' : 'text-emerald-400'
              }`}
            >
              {security.remoteManagementEnabled === null
                ? 'Unknown'
                : security.remoteManagementEnabled
                  ? 'Exposed (Action Needed)'
                  : 'LAN Only (Safe)'}
            </div>
            <div className="text-xs text-slate-400">Never expose admin UI to public WAN</div>
          </div>

          <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Wireless Encryption</span>
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-lg font-semibold text-white capitalize">
              {security.wirelessEncryptionStatus}
            </div>
            <div className="text-xs text-slate-400">
              Device Audit: {security.unknownDeviceCount} flagged client(s)
            </div>
          </div>

          <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Firmware Posture</span>
              <RefreshCw className="w-4 h-4 text-cyan-400" />
            </div>
            <div className="text-sm font-mono font-semibold text-white truncate">
              {security.firmwareVersion}
            </div>
            <div className="text-xs text-slate-400 line-clamp-2">
              {security.firmwareUpdateGuidance}
            </div>
          </div>
        </div>
      ) : (
        <UnsupportedNotice
          featureName="Automated Security Audit"
          detail="This router adapter does not yet expose firewall or WAN management inspection APIs."
        />
      )}

      {/* Security Notifications & Admin Password / Reboot */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">
              Security Notifications
            </h2>
            <ShieldAlert className="w-4 h-4 text-cyan-400" />
          </div>

          {security && security.notifications.length > 0 ? (
            <div className="space-y-3">
              {security.notifications.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-[#162844] bg-[#071020] p-4 space-y-1.5"
                >
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    {item.severity === 'critical' ? (
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    ) : item.severity === 'warning' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    )}
                    <span className="text-white">{item.title}</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{item.description}</p>
                  <p className="text-xs text-cyan-300">Guidance: {item.remediation}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-400">No active security alerts reported.</p>
          )}
        </div>

        <div className="space-y-6">
          {/* Router Admin Password Change */}
          <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-cyan-400" />
              <h2 className="text-base font-semibold text-white">Rotate Router Admin Password</h2>
            </div>

            {capabilities.supportsAdminPasswordChange ? (
              <form onSubmit={handlePasswordSubmit} className="space-y-3">
                <p className="text-xs text-slate-400">
                  Sent directly to the router over your encrypted backend session. Never stored in browser storage or Firestore.
                </p>
                <input
                  type="password"
                  required
                  minLength={10}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New router admin password (min 10 chars)"
                  className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2 text-sm text-white"
                />
                <input
                  type="password"
                  required
                  minLength={10}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm new router admin password"
                  className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2 text-sm text-white"
                />
                {pwdFeedback && (
                  <p className={`text-xs ${pwdFeedback.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {pwdFeedback.text}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 cursor-pointer"
                >
                  Update Router Password
                </button>
              </form>
            ) : (
              <UnsupportedNotice featureName="Remote Admin Password Rotation" />
            )}
          </div>

          {/* Router Reboot Control */}
          <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-3">
            <h2 className="text-base font-semibold text-white">Hardware Reboot</h2>
            <p className="text-xs text-slate-400">
              Gracefully restart the active router hardware. All connected clients will lose internet access for 60–120 seconds.
            </p>
            {rebootStatus && <p className="text-xs text-cyan-300">{rebootStatus}</p>}
            {capabilities.supportsReboot ? (
              <button
                type="button"
                onClick={() => setRebootModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-rose-500/40 px-4 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/10 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Reboot Router
              </button>
            ) : (
              <UnsupportedNotice featureName="Hardware Reboot" />
            )}
          </div>
        </div>
      </div>

      {rebootModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-xl border border-rose-500/40 bg-[#0B1528] p-6 space-y-4">
            <h3 className="text-base font-semibold text-white">Confirm Hardware Reboot</h3>
            <p className="text-sm text-slate-300">
              Are you sure you want to reboot this router now? Active connections will drop until boot completes.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRebootModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#1C3357] text-xs font-medium text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmReboot}
                className="px-4 py-2 rounded-lg bg-rose-500 text-xs font-semibold text-white hover:bg-rose-400 cursor-pointer"
              >
                Confirm Reboot
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
