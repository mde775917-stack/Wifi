import React, { useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  KeyRound,
  Lock,
  Plus,
  Router,
  Shield,
  Trash2,
  Wifi,
  XCircle,
} from 'lucide-react';
import type {
  BrandSupportProfile,
  ConnectionDiagnosticResult,
  ConnectionMethod,
  RouterBrand,
  RouterCredentials,
  SavedRouterProfile,
} from '../types/router';

interface RoutersViewProps {
  brandCatalog: BrandSupportProfile[];
  savedRouters: SavedRouterProfile[];
  activeRouterId: string;
  sessionIdsByRouter: Record<string, string>;
  isSignedIn: boolean;
  onSelectRouter: (routerId: string) => void;
  onRunDiagnostics: (creds: RouterCredentials) => Promise<ConnectionDiagnosticResult>;
  onConnectAndSaveRouter: (
    customName: string,
    creds: RouterCredentials,
    existingRouterId?: string,
  ) => Promise<{ connected: boolean; message: string; diagnostic: ConnectionDiagnosticResult }>;
  onRemoveRouter: (routerId: string) => Promise<void>;
}

const CONNECTION_METHOD_LABELS: Record<ConnectionMethod, string> = {
  openwrt_ubus: 'OpenWrt ubus / JSON-RPC',
  mikrotik_rest: 'MikroTik RouterOS REST API',
  local_https: 'Local LAN HTTPS',
  local_http: 'Local LAN HTTP',
  vendor_api: 'Official Vendor Local API',
  ssh: 'SSH (Authorized Devices)',
  snmp: 'SNMP Read Telemetry',
};

export const RoutersView: React.FC<RoutersViewProps> = ({
  brandCatalog,
  savedRouters,
  activeRouterId,
  sessionIdsByRouter,
  isSignedIn,
  onSelectRouter,
  onRunDiagnostics,
  onConnectAndSaveRouter,
  onRemoveRouter,
}) => {
  const [brand, setBrand] = useState<RouterBrand>('OpenWrt');
  const [customName, setCustomName] = useState('');
  const [model, setModel] = useState('NanoPi R4S');
  const [ipAddress, setIpAddress] = useState('192.168.1.1');
  const [port, setPort] = useState(80);
  const [connectionMethod, setConnectionMethod] = useState<ConnectionMethod>('openwrt_ubus');
  const [username, setUsername] = useState('root');
  const [password, setPassword] = useState('');

  const [testing, setTesting] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [diagnostic, setDiagnostic] = useState<ConnectionDiagnosticResult | null>(null);
  const [wizardError, setWizardError] = useState<string | null>(null);
  const [wizardSuccess, setWizardSuccess] = useState<string | null>(null);

  // Reconnect modal for saved Firestore router without an active backend session
  const [reconnectingRouter, setReconnectingRouter] = useState<SavedRouterProfile | null>(null);
  const [reconnectPassword, setReconnectPassword] = useState('');
  const [reconnectError, setReconnectError] = useState<string | null>(null);
  const [reconnecting, setReconnecting] = useState(false);

  const selectedBrandProfile = useMemo(
    () => brandCatalog.find((b) => b.brand === brand) || brandCatalog[0],
    [brandCatalog, brand],
  );

  const handleBrandChange = (nextBrand: RouterBrand) => {
    setBrand(nextBrand);
    const profile = brandCatalog.find((b) => b.brand === nextBrand);
    if (profile) {
      setModel(profile.popularModels[0] || `${nextBrand} Router`);
      setIpAddress(profile.defaultIp);
      setPort(profile.defaultPort);
      setConnectionMethod(profile.recommendedMethod);
      setUsername(nextBrand === 'OpenWrt' ? 'root' : 'admin');
    }
    setDiagnostic(null);
    setWizardError(null);
    setWizardSuccess(null);
  };

  const buildCredentials = (): RouterCredentials => ({
    brand,
    model: model.trim(),
    ipAddress: ipAddress.trim(),
    port: Number(port),
    connectionMethod,
    username: username.trim(),
    password,
  });

  const handleTestConnection = async () => {
    setWizardError(null);
    setWizardSuccess(null);
    if (!isSignedIn) {
      setWizardError('Sign in with Google to run live backend connection diagnostics.');
      return;
    }
    if (!ipAddress.trim()) {
      setWizardError('Enter a router IP address or hostname.');
      return;
    }
    setTesting(true);
    try {
      const result = await onRunDiagnostics(buildCredentials());
      setDiagnostic(result);
    } catch (err) {
      setWizardError(err instanceof Error ? err.message : 'Diagnostic probe failed.');
    } finally {
      setTesting(false);
    }
  };

  const handleConnectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWizardError(null);
    setWizardSuccess(null);
    if (!isSignedIn) {
      setWizardError('Sign in with Google to establish an encrypted live router session.');
      return;
    }
    if (!customName.trim() || !ipAddress.trim() || !username.trim() || !password) {
      setWizardError('All connection fields including router password are required.');
      return;
    }

    setConnecting(true);
    try {
      const outcome = await onConnectAndSaveRouter(customName.trim(), buildCredentials());
      setDiagnostic(outcome.diagnostic);
      if (outcome.connected) {
        setWizardSuccess(outcome.message);
        setPassword('');
        setCustomName('');
      } else {
        setWizardError(outcome.message);
      }
    } catch (err) {
      setWizardError(err instanceof Error ? err.message : 'Connection failed.');
    } finally {
      setConnecting(false);
    }
  };

  const handleReconnectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reconnectingRouter || !reconnectPassword) return;
    setReconnecting(true);
    setReconnectError(null);
    try {
      const outcome = await onConnectAndSaveRouter(
        reconnectingRouter.customName,
        {
          brand: reconnectingRouter.brand,
          model: reconnectingRouter.model,
          ipAddress: reconnectingRouter.ipAddress,
          port: reconnectingRouter.port,
          connectionMethod: reconnectingRouter.connectionMethod,
          username: reconnectingRouter.username,
          password: reconnectPassword,
        },
        reconnectingRouter.id,
      );
      if (outcome.connected) {
        setReconnectPassword('');
        setReconnectingRouter(null);
      } else {
        setReconnectError(outcome.message);
      }
    } catch (err) {
      setReconnectError(err instanceof Error ? err.message : 'Reconnection failed.');
    } finally {
      setReconnecting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Multi-Router Switcher */}
      <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">Managed Routers</h2>
            <p className="text-xs text-slate-400">
              Switch between your saved routers and active encrypted backend sessions
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-300">
            {savedRouters.length} saved router{savedRouters.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {savedRouters.map((r) => {
            const active = r.id === activeRouterId;
            const hasSession = Boolean(sessionIdsByRouter[r.id]);
            return (
              <div
                key={r.id}
                className={`rounded-xl border p-4 space-y-3 transition-colors ${
                  active
                    ? 'border-cyan-500 bg-[#0D1E38]'
                    : 'border-[#162844] bg-[#071020] hover:border-[#24406B]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-white flex items-center gap-2">
                      <Router className="w-4 h-4 text-cyan-400 shrink-0" />
                      <span className="truncate">{r.customName}</span>
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {r.brand} · {r.model}
                    </div>
                  </div>
                  <span
                    className={`text-[11px] font-mono ${
                      hasSession ? 'text-emerald-400' : 'text-amber-300'
                    }`}
                  >
                    {hasSession ? 'live' : 'offline'}
                  </span>
                </div>

                <div className="text-xs font-mono tabular-nums text-slate-300">
                  {r.ipAddress}:{r.port} · {r.connectionMethod}
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  {hasSession ? (
                    <button
                      type="button"
                      onClick={() => onSelectRouter(r.id)}
                      className={`flex-1 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                        active
                          ? 'bg-cyan-500 text-slate-950'
                          : 'border border-[#1C3357] text-slate-200 hover:border-cyan-500/40'
                      }`}
                    >
                      {active ? 'Active Router' : 'Switch To Router'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setReconnectingRouter(r);
                        setReconnectPassword('');
                        setReconnectError(null);
                      }}
                      className="flex-1 py-2 rounded-lg border border-cyan-500/40 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/10 cursor-pointer"
                    >
                      Connect Session
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onRemoveRouter(r.id)}
                    title="Remove router connection"
                    className="p-2 rounded-lg border border-rose-500/30 text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}

          {savedRouters.length === 0 && (
            <div className="md:col-span-3 rounded-lg border border-dashed border-[#1E3254] p-6 text-center text-sm text-slate-400">
              {isSignedIn
                ? 'No routers configured yet. Use the Router Connection Wizard below to test and connect a router.'
                : 'Sign in with Google and use the Router Connection Wizard below to connect your routers.'}
            </div>
          )}
        </div>
      </div>

      {/* Router Connection Wizard */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <form
          onSubmit={handleConnectSubmit}
          className="lg:col-span-2 rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-5"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Plus className="w-5 h-5 text-cyan-400" />
              <div>
                <h2 className="text-base font-semibold text-white">Router Connection Wizard</h2>
                <p className="text-xs text-slate-400">
                  Credentials are encrypted in backend memory only and never stored in browser storage or Firestore
                </p>
              </div>
            </div>
            <Lock className="w-4 h-4 text-emerald-400 shrink-0" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Router Brand</label>
              <select
                value={brand}
                onChange={(e) => handleBrandChange(e.target.value as RouterBrand)}
                className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2.5 text-sm text-white"
              >
                {brandCatalog.map((b) => (
                  <option key={b.brand} value={b.brand}>
                    {b.brand}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Custom Router Name</label>
              <input
                type="text"
                required
                maxLength={64}
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="e.g. Branch Core Gateway"
                className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2.5 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Router Model</label>
              <input
                type="text"
                required
                maxLength={80}
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="e.g. RT-AX88U Pro"
                className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2.5 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Connection Method</label>
              <select
                value={connectionMethod}
                onChange={(e) => setConnectionMethod(e.target.value as ConnectionMethod)}
                className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2.5 text-sm text-white"
              >
                {(Object.keys(CONNECTION_METHOD_LABELS) as ConnectionMethod[]).map((m) => (
                  <option key={m} value={m}>
                    {CONNECTION_METHOD_LABELS[m]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Router IP / Hostname</label>
              <input
                type="text"
                required
                value={ipAddress}
                onChange={(e) => setIpAddress(e.target.value)}
                placeholder="192.168.1.1"
                className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2.5 text-sm text-white font-mono"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Management Port</label>
              <input
                type="number"
                required
                min={1}
                max={65535}
                value={port}
                onChange={(e) => setPort(Number(e.target.value))}
                className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2.5 text-sm text-white font-mono"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Admin Username</label>
              <input
                type="text"
                required
                maxLength={64}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2.5 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Admin Password (Backend Session Only)
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Never persisted client-side"
                className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2.5 text-sm text-white font-mono"
              />
            </div>
          </div>

          {wizardError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
              {wizardError}
            </div>
          )}
          {wizardSuccess && (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
              {wizardSuccess}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={testing || connecting}
              onClick={handleTestConnection}
              className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/40 px-4 py-2.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/10 cursor-pointer"
            >
              <Activity className="w-4 h-4" />
              {testing ? 'Probing Router...' : 'Test Connection'}
            </button>
            <button
              type="submit"
              disabled={connecting || testing}
              className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-5 py-2.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 cursor-pointer"
            >
              <Wifi className="w-4 h-4" />
              {connecting ? 'Authenticating...' : 'Connect & Save Profile'}
            </button>
          </div>
        </form>

        {/* Brand Capability & Diagnostic Panel */}
        <div className="space-y-5">
          {selectedBrandProfile && (
            <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-cyan-400" />
                <h3 className="text-sm font-semibold text-white">
                  {selectedBrandProfile.brand} Adapter Profile
                </h3>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {selectedBrandProfile.protocolSummary}
              </p>
              <p className="text-xs text-slate-400 leading-relaxed">
                {selectedBrandProfile.capabilities.integrationNote}
              </p>
              <div className="pt-2 border-t border-[#162844] text-xs text-slate-400">
                Supported models include:{' '}
                <span className="text-slate-200">
                  {selectedBrandProfile.popularModels.join(', ')}
                </span>
              </div>
            </div>
          )}

          {diagnostic && (
            <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">Connection Diagnostics</h3>
                <span className="text-xs font-mono tabular-nums text-cyan-300">
                  {diagnostic.latencyMs} ms
                </span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{diagnostic.summary}</p>
              <div className="space-y-2 pt-1">
                {diagnostic.steps.map((s) => (
                  <div
                    key={s.step}
                    className="rounded-lg border border-[#162844] bg-[#071020] p-2.5 text-xs space-y-1"
                  >
                    <div className="flex items-center gap-1.5 font-medium">
                      {s.passed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      )}
                      <span className="text-white">{s.step}</span>
                    </div>
                    <div className="text-slate-400 pl-5">{s.detail}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Reconnect Session Modal */}
      {reconnectingRouter && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <form
            onSubmit={handleReconnectSubmit}
            className="w-full max-w-sm rounded-xl border border-[#1E3254] bg-[#0B1528] p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-cyan-400" />
              <h3 className="text-base font-semibold text-white">
                Connect · {reconnectingRouter.customName}
              </h3>
            </div>
            <p className="text-xs text-slate-400">
              Enter the admin password for {reconnectingRouter.username}@{reconnectingRouter.ipAddress}:{reconnectingRouter.port} to establish an encrypted backend session.
            </p>
            <input
              type="password"
              required
              autoFocus
              value={reconnectPassword}
              onChange={(e) => setReconnectPassword(e.target.value)}
              placeholder="Router admin password"
              className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2.5 text-sm text-white font-mono"
            />
            {reconnectError && <p className="text-xs text-rose-300">{reconnectError}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReconnectingRouter(null)}
                className="px-4 py-2 rounded-lg border border-[#1C3357] text-xs font-medium text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reconnecting}
                className="px-4 py-2 rounded-lg bg-cyan-500 text-xs font-semibold text-slate-950 hover:bg-cyan-400 cursor-pointer"
              >
                {reconnecting ? 'Connecting...' : 'Open Session'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
