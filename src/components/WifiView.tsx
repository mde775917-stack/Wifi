import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Lock,
  Radio,
  ShieldCheck,
  Users,
  Wifi,
} from 'lucide-react';
import {
  UNSUPPORTED_FEATURE_MESSAGE,
  type RouterCapabilities,
  type WifiSecurityMode,
  type WifiSettings,
  type WifiUpdatePayload,
} from '../types/router';
import { UnsupportedNotice } from './UnsupportedNotice';

interface WifiViewProps {
  wifi: WifiSettings | null;
  capabilities: RouterCapabilities;
  onApplyWifi: (payload: WifiUpdatePayload) => Promise<{ success: boolean; message: string }>;
}

export const WifiView: React.FC<WifiViewProps> = ({
  wifi,
  capabilities,
  onApplyWifi,
}) => {
  const [draft, setDraft] = useState<WifiSettings | null>(wifi);
  const [pass24, setPass24] = useState('');
  const [pass5, setPass5] = useState('');
  const [passGuest, setPassGuest] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setDraft(wifi);
    setPass24('');
    setPass5('');
    setPassGuest('');
  }, [wifi]);

  if (!draft) {
    return (
      <UnsupportedNotice
        featureName="Wireless Radio Configuration"
        detail="Connect a compatible router or load wireless settings to configure 2.4GHz, 5GHz, and Guest WiFi."
      />
    );
  }

  const securityOptions: WifiSecurityMode[] = capabilities.supportsWpa3
    ? ['WPA2/WPA3-Mixed', 'WPA3-SAE', 'WPA2-PSK', 'Open']
    : ['WPA2-PSK', 'Open'];

  const validateBeforeConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    if (pass24 && pass24.length < 8) {
      setStatusMsg({ ok: false, text: '2.4GHz passphrase must be at least 8 characters.' });
      return;
    }
    if (pass5 && pass5.length < 8) {
      setStatusMsg({ ok: false, text: '5GHz passphrase must be at least 8 characters.' });
      return;
    }
    if (passGuest && passGuest.length < 8) {
      setStatusMsg({ ok: false, text: 'Guest WiFi passphrase must be at least 8 characters.' });
      return;
    }
    setConfirmOpen(true);
  };

  const handleConfirmApply = async () => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const payload: WifiUpdatePayload = {
        band24: {
          ...draft.band24,
          ...(pass24 ? { password: pass24 } : {}),
        },
        band5: {
          ...draft.band5,
          ...(pass5 ? { password: pass5 } : {}),
        },
        guest: {
          ...draft.guest,
          ...(passGuest ? { password: passGuest } : {}),
        },
        wpsEnabled: draft.wpsEnabled,
      };
      const res = await onApplyWifi(payload);
      setStatusMsg({ ok: res.success, text: res.message });
      if (res.success) {
        setPass24('');
        setPass5('');
        setPassGuest('');
      }
    } catch (err) {
      setStatusMsg({ ok: false, text: err instanceof Error ? err.message : 'Failed to apply settings.' });
    } finally {
      setSaving(false);
      setConfirmOpen(false);
    }
  };

  const strongSecurity =
    draft.band5.securityMode !== 'Open' && draft.band24.securityMode !== 'Open' && !draft.wpsEnabled;

  return (
    <form onSubmit={validateBeforeConfirm} className="space-y-6">
      {/* Wireless Security Status Summary */}
      <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldCheck
            className={`w-5 h-5 mt-0.5 shrink-0 ${strongSecurity ? 'text-emerald-400' : 'text-amber-400'}`}
          />
          <div>
            <h2 className="text-base font-semibold text-white">
              Wireless Security Status · {strongSecurity ? 'Protected' : 'Review Recommended'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {draft.wpsEnabled
                ? 'WPS is active. Disable WPS PIN setup to harden wireless access.'
                : 'WPA encryption active and WPS disabled.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowPasswords((v) => !v)}
          className="inline-flex items-center gap-2 rounded-lg border border-[#1C3357] bg-[#071020] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-cyan-500/40 cursor-pointer self-start"
        >
          {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          {showPasswords ? 'Mask New Passwords' : 'Show New Passwords'}
        </button>
      </div>

      {statusMsg && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            statusMsg.ok
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {/* 2.4 GHz & 5 GHz Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 2.4 GHz */}
        <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Radio className="w-5 h-5 text-cyan-400" />
              <div>
                <h3 className="text-base font-semibold text-white">2.4 GHz Radio</h3>
                <p className="text-xs text-slate-400">Long-range IoT and legacy compatibility</p>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.band24.enabled}
                onChange={(e) =>
                  setDraft({ ...draft, band24: { ...draft.band24, enabled: e.target.checked } })
                }
                className="accent-cyan-500 w-4 h-4"
              />
              Enabled
            </label>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Network SSID</label>
              <input
                type="text"
                required
                maxLength={32}
                value={draft.band24.ssid}
                onChange={(e) =>
                  setDraft({ ...draft, band24: { ...draft.band24, ssid: e.target.value } })
                }
                className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">
                New WiFi Password (leave blank to keep existing)
              </label>
              <input
                type={showPasswords ? 'text' : 'password'}
                value={pass24}
                onChange={(e) => setPass24(e.target.value)}
                placeholder="••••••••••••"
                className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2 text-sm text-white font-mono"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Security Mode</label>
                <select
                  value={draft.band24.securityMode}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      band24: { ...draft.band24, securityMode: e.target.value as WifiSecurityMode },
                    })
                  }
                  className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2 text-sm text-white"
                >
                  {securityOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Channel</label>
                <select
                  disabled={!capabilities.supportsChannelConfig}
                  value={draft.band24.channel}
                  onChange={(e) =>
                    setDraft({ ...draft, band24: { ...draft.band24, channel: e.target.value } })
                  }
                  className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2 text-sm text-white disabled:opacity-50"
                >
                  {['Auto', '1', '6', '11'].map((ch) => (
                    <option key={ch} value={ch}>
                      Channel {ch}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-300 pt-1 cursor-pointer">
              <input
                type="checkbox"
                disabled={!capabilities.supportsHideSsid}
                checked={draft.band24.hidden}
                onChange={(e) =>
                  setDraft({ ...draft, band24: { ...draft.band24, hidden: e.target.checked } })
                }
                className="accent-cyan-500 w-4 h-4"
              />
              Hide SSID Broadcast
            </label>
          </div>
        </div>

        {/* 5 GHz */}
        <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Wifi className="w-5 h-5 text-blue-400" />
              <div>
                <h3 className="text-base font-semibold text-white">5 GHz Radio</h3>
                <p className="text-xs text-slate-400">High-throughput primary workstation band</p>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.band5.enabled}
                onChange={(e) =>
                  setDraft({ ...draft, band5: { ...draft.band5, enabled: e.target.checked } })
                }
                className="accent-cyan-500 w-4 h-4"
              />
              Enabled
            </label>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Network SSID</label>
              <input
                type="text"
                required
                maxLength={32}
                value={draft.band5.ssid}
                onChange={(e) =>
                  setDraft({ ...draft, band5: { ...draft.band5, ssid: e.target.value } })
                }
                className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">
                New WiFi Password (leave blank to keep existing)
              </label>
              <input
                type={showPasswords ? 'text' : 'password'}
                value={pass5}
                onChange={(e) => setPass5(e.target.value)}
                placeholder="••••••••••••"
                className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2 text-sm text-white font-mono"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Security Mode</label>
                <select
                  value={draft.band5.securityMode}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      band5: { ...draft.band5, securityMode: e.target.value as WifiSecurityMode },
                    })
                  }
                  className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2 text-sm text-white"
                >
                  {securityOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Channel</label>
                <select
                  disabled={!capabilities.supportsChannelConfig}
                  value={draft.band5.channel}
                  onChange={(e) =>
                    setDraft({ ...draft, band5: { ...draft.band5, channel: e.target.value } })
                  }
                  className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2 text-sm text-white disabled:opacity-50"
                >
                  {['Auto', '36', '40', '44', '48', '149', '153', '157', '161'].map((ch) => (
                    <option key={ch} value={ch}>
                      Channel {ch}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!capabilities.supportsHideSsid}
                  checked={draft.band5.hidden}
                  onChange={(e) =>
                    setDraft({ ...draft, band5: { ...draft.band5, hidden: e.target.checked } })
                  }
                  className="accent-cyan-500 w-4 h-4"
                />
                Hide SSID Broadcast
              </label>
              {!capabilities.supportsWpa3 && (
                <span className="text-[11px] text-amber-300">WPA3: {UNSUPPORTED_FEATURE_MESSAGE}</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Guest WiFi & Save Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-4">
          {capabilities.supportsGuestWifi ? (
            <>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Users className="w-5 h-5 text-cyan-400" />
                  <div>
                    <h3 className="text-base font-semibold text-white">Guest Network Isolation</h3>
                    <p className="text-xs text-slate-400">
                      Separate visitor traffic from internal LAN subnets
                    </p>
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.guest.enabled}
                    onChange={(e) =>
                      setDraft({ ...draft, guest: { ...draft.guest, enabled: e.target.checked } })
                    }
                    className="accent-cyan-500 w-4 h-4"
                  />
                  Enabled
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Guest SSID</label>
                  <input
                    type="text"
                    maxLength={32}
                    value={draft.guest.ssid}
                    onChange={(e) =>
                      setDraft({ ...draft, guest: { ...draft.guest, ssid: e.target.value } })
                    }
                    className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Guest Password</label>
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    value={passGuest}
                    onChange={(e) => setPassGuest(e.target.value)}
                    placeholder="Leave blank to keep existing"
                    className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2 text-sm text-white font-mono"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.guest.isolateClients}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      guest: { ...draft.guest, isolateClients: e.target.checked },
                    })
                  }
                  className="accent-cyan-500 w-4 h-4"
                />
                Enforce AP Client Isolation (block LAN &amp; peer discovery)
              </label>
            </>
          ) : (
            <UnsupportedNotice featureName="Guest WiFi Configuration" />
          )}
        </div>

        <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-cyan-400" />
            <h3 className="text-base font-semibold text-white">Apply Radio Configuration</h3>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            Applying wireless changes restarts the router wireless daemon. Connected WiFi clients will temporarily disconnect.
          </p>
          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.wpsEnabled}
              onChange={(e) => setDraft({ ...draft, wpsEnabled: e.target.checked })}
              className="accent-cyan-500 w-4 h-4"
            />
            Enable WPS Push-Button (Not recommended)
          </label>
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-lg bg-cyan-500 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 transition-colors cursor-pointer"
          >
            Save Wireless Settings
          </button>
        </div>
      </div>

      {/* Mandatory Disconnect Confirmation Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-xl border border-amber-500/40 bg-[#0B1528] p-6 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-6 h-6 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-base font-semibold text-white">
                  Confirm Wireless Restart
                </h3>
                <p className="text-sm text-slate-300 mt-1 leading-relaxed">
                  Applying new SSID, password, channel, or security settings will temporarily disconnect all wireless devices—including this device if connected over WiFi.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#1C3357] text-xs font-medium text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmApply}
                className="px-4 py-2 rounded-lg bg-amber-500 text-xs font-semibold text-slate-950 hover:bg-amber-400 cursor-pointer"
              >
                {saving ? 'Applying...' : 'Confirm & Apply'}
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
};
