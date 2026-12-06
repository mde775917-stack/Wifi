import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Activity,
  BookOpen,
  ChevronRight,
  Laptop,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Router,
  ShieldCheck,
  UserCog,
  Wifi,
  X,
} from 'lucide-react';
import { AdminPanelView } from './components/AdminPanelView';
import { BandwidthView } from './components/BandwidthView';
import { DashboardView } from './components/DashboardView';
import { DeploymentDocsView } from './components/DeploymentDocsView';
import { DevicesView } from './components/DevicesView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { RoutersView } from './components/RoutersView';
import { SecurityView } from './components/SecurityView';
import { WifiView } from './components/WifiView';
import { FALLBACK_BRAND_CATALOG } from './data/brandCatalog';
import { auth, googleProvider } from './lib/firebase';
import {
  deleteRouterProfile,
  ensureUserProfile,
  fetchUserRouters,
  logActivity,
  logDiagnostic,
  saveRouterProfile,
  type UserProfileRecord,
} from './services/firestoreService';
import {
  connectLiveRouter,
  disconnectLiveRouter,
  fetchAdapterCatalog,
  fetchLiveTelemetry,
  rebootLiveRouter,
  runRouterDiagnostics,
  setLiveBandwidthLimit,
  setLiveDeviceAccess,
  updateLiveAdminPassword,
  updateLiveWifi,
} from './services/routerApi';
import {
  UNSUPPORTED_FEATURE_MESSAGE,
  type BrandSupportProfile,
  type ConnectedDevice,
  type RouterCapabilities,
  type RouterCredentials,
  type RouterInfo,
  type SavedRouterProfile,
  type SecurityAudit,
  type TrafficStats,
  type WifiSettings,
  type WifiUpdatePayload,
} from './types/router';

type ActiveTab =
  | 'dashboard'
  | 'devices'
  | 'wifi'
  | 'bandwidth'
  | 'security'
  | 'routers'
  | 'admin'
  | 'docs';

const TAB_TITLES: Record<ActiveTab, string> = {
  dashboard: 'Network Overview',
  devices: 'Connected Devices',
  wifi: 'WiFi Management',
  bandwidth: 'Bandwidth & QoS',
  security: 'Security Center',
  routers: 'Multi-Router Manager',
  admin: 'Admin Panel',
  docs: 'Setup & APK Guide',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('routers');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Firebase Auth & Profile
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfileRecord | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  // Router Catalog & Live State
  const [brandCatalog, setBrandCatalog] = useState<BrandSupportProfile[]>(FALLBACK_BRAND_CATALOG);
  const [savedRouters, setSavedRouters] = useState<SavedRouterProfile[]>([]);
  const [activeLiveRouterId, setActiveLiveRouterId] = useState<string>('');
  const [sessionIdsByRouter, setSessionIdsByRouter] = useState<Record<string, string>>({});
  const [liveTelemetry, setLiveTelemetry] = useState<{
    capabilities: RouterCapabilities;
    info: RouterInfo | null;
    devices: ConnectedDevice[];
    wifi: WifiSettings | null;
    traffic: TrafficStats | null;
    security: SecurityAudit | null;
  } | null>(null);
  const [telemetryLoading, setTelemetryLoading] = useState(false);

  useEffect(() => {
    fetchAdapterCatalog()
      .then((brands) => {
        if (brands.length > 0) setBrandCatalog(brands);
      })
      .catch(() => {
        // Fallback brand catalog already loaded.
      });
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          const profile = await ensureUserProfile(user);
          setUserProfile(profile);
          const routers = await fetchUserRouters(profile.uid);
          setSavedRouters(routers);
          if (routers.length > 0 && !activeLiveRouterId) {
            setActiveLiveRouterId(routers[0].id);
          }
        } catch (err) {
          setAuthError(err instanceof Error ? err.message : 'Failed to initialize user profile.');
        }
      } else {
        setUserProfile(null);
        setSavedRouters([]);
        setSessionIdsByRouter({});
        setLiveTelemetry(null);
      }
      setAuthReady(true);
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeSessionId = sessionIdsByRouter[activeLiveRouterId];

  useEffect(() => {
    if (!activeSessionId) {
      setLiveTelemetry(null);
      return;
    }
    let cancelled = false;
    setTelemetryLoading(true);
    fetchLiveTelemetry(activeSessionId)
      .then((data) => {
        if (cancelled) return;
        setLiveTelemetry({
          capabilities: data.capabilities,
          info: data.info.success && data.info.data ? data.info.data : null,
          devices: data.devices.success && data.devices.data ? data.devices.data : [],
          wifi: data.wifi.success && data.wifi.data ? data.wifi.data : null,
          traffic: data.traffic.success && data.traffic.data ? data.traffic.data : null,
          security: data.security.success && data.security.data ? data.security.data : null,
        });
      })
      .catch(() => {
        if (!cancelled) setLiveTelemetry(null);
      })
      .finally(() => {
        if (!cancelled) setTelemetryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeSessionId]);

  const activeLiveProfile = useMemo(
    () => savedRouters.find((r) => r.id === activeLiveRouterId) || null,
    [savedRouters, activeLiveRouterId],
  );

  const activeLiveFallbackCapabilities = useMemo(() => {
    if (!activeLiveProfile) return brandCatalog[0].capabilities;
    return (
      brandCatalog.find((b) => b.brand === activeLiveProfile.brand)?.capabilities ||
      brandCatalog[0].capabilities
    );
  }, [activeLiveProfile, brandCatalog]);

  const currentCapabilities = liveTelemetry?.capabilities || activeLiveFallbackCapabilities;

  const currentRouterInfo: RouterInfo | null =
    liveTelemetry?.info ||
    (activeLiveProfile
      ? {
          brand: activeLiveProfile.brand,
          model: activeLiveProfile.model,
          firmwareVersion: activeLiveProfile.firmwareVersion || 'Pending session',
          ipAddress: activeLiveProfile.ipAddress,
          dnsServers: [],
          uptimeSeconds: 0,
          cpuUsagePercent: null,
          ramUsagePercent: null,
          ramTotalMb: null,
          ramUsedMb: null,
          temperatureC: null,
          connectedDeviceCount: 0,
          connectionStatus: activeSessionId ? 'connected' : 'disconnected',
          activeProtocol: activeLiveProfile.connectionMethod,
        }
      : null);

  const currentDevices = liveTelemetry?.devices || [];
  const currentWifi = liveTelemetry?.wifi || null;
  const currentTraffic = liveTelemetry?.traffic || null;
  const currentSecurity = liveTelemetry?.security || null;

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in cancelled or blocked.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleToggleBlock = async (device: ConnectedDevice) => {
    if (!activeSessionId) throw new Error('Connect an active live router session first.');
    const res = await setLiveDeviceAccess(activeSessionId, device.macAddress, !device.blocked);
    if (!res.supported || !res.success) throw new Error(res.message);
    if (userProfile) {
      await logActivity(
        userProfile.uid,
        userProfile.displayName,
        `${device.blocked ? 'Unblocked' : 'Blocked'} device ${device.macAddress}`,
        activeLiveProfile?.customName || 'Router',
        'device',
        'warning',
      );
    }
  };

  const handleRenameDevice = async () => {
    throw new Error(UNSUPPORTED_FEATURE_MESSAGE);
  };

  const handleSetBandwidthLimit = async (
    device: ConnectedDevice,
    downloadKbps: number | null,
    uploadKbps: number | null,
  ) => {
    if (!activeSessionId) throw new Error('Connect an active live router session first.');
    const res = await setLiveBandwidthLimit(
      activeSessionId,
      device.macAddress,
      downloadKbps,
      uploadKbps,
    );
    if (!res.supported || !res.success) throw new Error(res.message);
  };

  const handleApplyWifi = async (payload: WifiUpdatePayload) => {
    if (!activeSessionId) {
      return { success: false, message: 'Connect an active live router session first.' };
    }
    const res = await updateLiveWifi(activeSessionId, payload);
    if (res.success && userProfile) {
      await logActivity(
        userProfile.uid,
        userProfile.displayName,
        'Updated wireless radio settings',
        activeLiveProfile?.customName || 'Router',
        'wifi',
        'warning',
      );
    }
    return { success: res.success, message: res.message };
  };

  const handleChangeRouterPassword = async (newPassword: string) => {
    if (!activeSessionId) {
      return { success: false, message: 'Connect an active live router session first.' };
    }
    const res = await updateLiveAdminPassword(activeSessionId, newPassword);
    if (res.success && userProfile) {
      await logActivity(
        userProfile.uid,
        userProfile.displayName,
        'Rotated router administrator password',
        activeLiveProfile?.customName || 'Router',
        'security',
        'critical',
      );
    }
    return { success: res.success, message: res.message };
  };

  const handleRebootRouter = async () => {
    if (!activeSessionId) {
      return { success: false, message: 'Connect an active live router session first.' };
    }
    const res = await rebootLiveRouter(activeSessionId);
    if (res.success && userProfile) {
      await logActivity(
        userProfile.uid,
        userProfile.displayName,
        'Initiated router reboot',
        activeLiveProfile?.customName || 'Router',
        'security',
        'warning',
      );
    }
    return { success: res.success, message: res.message };
  };

  const handleRunDiagnostics = async (creds: RouterCredentials) => {
    const res = await runRouterDiagnostics(creds);
    if (userProfile) {
      await logDiagnostic(userProfile.uid, {
        routerBrand: creds.brand,
        targetHost: `${creds.ipAddress}:${creds.port}`,
        protocol: creds.connectionMethod,
        status: res.diagnostic.status,
        latencyMs: res.diagnostic.latencyMs,
        summary: res.diagnostic.summary,
      });
    }
    return res.diagnostic;
  };

  const handleConnectAndSaveRouter = async (
    customName: string,
    creds: RouterCredentials,
    existingRouterId?: string,
  ) => {
    if (!userProfile) {
      throw new Error('Authentication required.');
    }
    const routerId = existingRouterId || `rtr_${Date.now()}`;
    const outcome = await connectLiveRouter(routerId, creds);

    if (outcome.connected && outcome.sessionId) {
      const featureKeys = Object.entries(outcome.capabilities)
        .filter(([, val]) => val === true)
        .map(([key]) => key.replace(/^supports/, '').toLowerCase())
        .slice(0, 16);

      const newProfile: SavedRouterProfile = {
        id: routerId,
        ownerUid: userProfile.uid,
        customName,
        brand: creds.brand,
        model: creds.model,
        ipAddress: creds.ipAddress,
        port: creds.port,
        connectionMethod: creds.connectionMethod,
        username: creds.username,
        status: 'connected',
        firmwareVersion: outcome.firmwareVersion || 'Verified',
        supportedFeatures: featureKeys,
      };

      await saveRouterProfile(userProfile.uid, newProfile);
      await logActivity(
        userProfile.uid,
        userProfile.displayName,
        `Connected live ${creds.brand} router`,
        customName,
        'router',
        'info',
      );
      const updatedRouters = await fetchUserRouters(userProfile.uid);
      setSavedRouters(updatedRouters);
      setSessionIdsByRouter((prev) => ({ ...prev, [routerId]: outcome.sessionId! }));
      setActiveLiveRouterId(routerId);
      setActiveTab('dashboard');
    }

    return outcome;
  };

  const handleRemoveRouter = async (routerId: string) => {
    const sid = sessionIdsByRouter[routerId];
    if (sid) {
      await disconnectLiveRouter(sid).catch(() => {});
    }
    await deleteRouterProfile(routerId);
    if (userProfile) {
      const updated = await fetchUserRouters(userProfile.uid);
      setSavedRouters(updated);
      if (activeLiveRouterId === routerId) {
        setActiveLiveRouterId(updated[0]?.id || '');
      }
    }
  };

  const navItems: Array<{ id: ActiveTab; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'devices', label: 'Devices', icon: <Laptop className="w-4 h-4" /> },
    { id: 'wifi', label: 'WiFi', icon: <Wifi className="w-4 h-4" /> },
    { id: 'bandwidth', label: 'Bandwidth', icon: <Activity className="w-4 h-4" /> },
    { id: 'security', label: 'Security', icon: <ShieldCheck className="w-4 h-4" /> },
    { id: 'routers', label: 'Routers', icon: <Router className="w-4 h-4" /> },
    { id: 'admin', label: 'Admin Panel', icon: <UserCog className="w-4 h-4" /> },
    { id: 'docs', label: 'Setup & APK', icon: <BookOpen className="w-4 h-4" /> },
  ];

  const primaryMobileNav = navItems.slice(0, 4);

  return (
    <div className="min-h-screen bg-[#060D1A] text-[#E6EDF7] flex flex-col lg:flex-row">
      {/* Desktop Sidebar (260px) */}
      <aside className="hidden lg:flex lg:w-[260px] lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#162844] bg-[#081122] z-30">
        <div className="px-5 py-5 border-b border-[#162844]">
          <div className="flex items-center gap-2.5">
            <img
              src="/icon.svg"
              alt="WiFi Control Pro"
              className="w-8 h-8 rounded-lg shrink-0"
              referrerPolicy="no-referrer"
            />
            <div className="min-w-0">
              <div className="font-display font-bold text-base tracking-tight text-white truncate">
                WiFi Control Pro
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                One Dashboard · Smarter Control
              </div>
            </div>
          </div>
        </div>

        {/* Active Router Selector in Sidebar */}
        <div className="px-4 py-4 border-b border-[#162844] space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Active Router</span>
            <button
              type="button"
              onClick={() => setActiveTab('routers')}
              className="text-cyan-400 hover:text-cyan-300 font-medium cursor-pointer"
            >
              Add / Manage
            </button>
          </div>
          <select
            value={activeLiveRouterId}
            onChange={(e) => setActiveLiveRouterId(e.target.value)}
            className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2 text-xs font-medium text-white truncate"
          >
            {savedRouters.length > 0 ? (
              savedRouters.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.customName} ({r.ipAddress})
                </option>
              ))
            ) : (
              <option value="">No Routers Connected</option>
            )}
          </select>
        </div>

        {/* Primary Nav Links */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                    : 'text-slate-300 hover:bg-[#0D1A30] hover:text-white border border-transparent'
                }`}
              >
                <span className="inline-flex items-center gap-3">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {active && <ChevronRight className="w-3.5 h-3.5 text-cyan-400" />}
              </button>
            );
          })}
        </nav>

        {/* Auth & Account Footer */}
        <div className="p-4 border-t border-[#162844] space-y-3">
          {authReady && firebaseUser ? (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">
                  {userProfile?.displayName || firebaseUser.displayName}
                </div>
                <div className="text-[11px] text-slate-400 capitalize">
                  Role: {userProfile?.role || 'viewer'}
                </div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                title="Sign out"
                className="p-2 rounded-lg border border-[#1C3357] text-slate-300 hover:text-white cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 py-2.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              Sign In with Google
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-[260px] flex flex-col min-h-screen pb-20 lg:pb-0">
        {/* Top Bar (3-Zone Contract, compact 56px on mobile) */}
        <header className="sticky top-0 z-20 h-14 lg:h-16 border-b border-[#162844] bg-[#060D1A]/95 backdrop-blur-md px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden font-display font-bold text-sm text-white whitespace-nowrap shrink-0">
              WiFi Control Pro
            </span>
            <h1 className="hidden lg:block text-base font-semibold text-white whitespace-nowrap shrink-0">
              {TAB_TITLES[activeTab]}
            </h1>
            <span className="text-xs text-slate-400 truncate hidden sm:inline">
              {activeLiveProfile
                ? `${activeLiveProfile.customName} · ${activeLiveProfile.ipAddress}`
                : 'No active router selected'}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton />
            {!firebaseUser ? (
              <button
                type="button"
                onClick={handleSignIn}
                className="lg:hidden inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 whitespace-nowrap min-h-[40px] cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('routers')}
                className="hidden sm:inline-flex items-center gap-2 rounded-lg bg-[#0D1E38] border border-[#1C3357] px-3.5 py-2 text-xs font-medium text-white hover:border-cyan-500/40 whitespace-nowrap cursor-pointer"
              >
                <Router className="w-3.5 h-3.5 text-cyan-400" />
                Manage Routers
              </button>
            )}
          </div>
        </header>

        {/* Workspace Viewport */}
        <main className="flex-1 px-4 lg:px-8 py-6 max-w-7xl w-full mx-auto space-y-5">
          {authError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
              {authError}
            </div>
          )}

          {telemetryLoading && (
            <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-4 text-xs text-slate-300">
              Querying live router telemetry...
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              routerInfo={currentRouterInfo}
              capabilities={currentCapabilities}
              traffic={currentTraffic}
              deviceCount={currentDevices.length}
              onNavigate={(t) => setActiveTab(t)}
            />
          )}

          {activeTab === 'devices' && (
            <DevicesView
              devices={currentDevices}
              capabilities={currentCapabilities}
              onToggleBlock={handleToggleBlock}
              onRenameDevice={handleRenameDevice}
              onSetBandwidthLimit={handleSetBandwidthLimit}
            />
          )}

          {activeTab === 'wifi' && (
            <WifiView
              wifi={currentWifi}
              capabilities={currentCapabilities}
              onApplyWifi={handleApplyWifi}
            />
          )}

          {activeTab === 'bandwidth' && (
            <BandwidthView
              traffic={currentTraffic}
              devices={currentDevices}
              capabilities={currentCapabilities}
              onSetBandwidthLimit={handleSetBandwidthLimit}
            />
          )}

          {activeTab === 'security' && (
            <SecurityView
              security={currentSecurity}
              capabilities={currentCapabilities}
              onChangeRouterPassword={handleChangeRouterPassword}
              onRebootRouter={handleRebootRouter}
            />
          )}

          {activeTab === 'routers' && (
            <RoutersView
              brandCatalog={brandCatalog}
              savedRouters={savedRouters}
              activeRouterId={activeLiveRouterId}
              sessionIdsByRouter={sessionIdsByRouter}
              isSignedIn={Boolean(firebaseUser)}
              onSelectRouter={(id) => setActiveLiveRouterId(id)}
              onRunDiagnostics={handleRunDiagnostics}
              onConnectAndSaveRouter={handleConnectAndSaveRouter}
              onRemoveRouter={handleRemoveRouter}
            />
          )}

          {activeTab === 'admin' && (
            <AdminPanelView currentUser={userProfile} isSignedIn={Boolean(firebaseUser)} />
          )}

          {activeTab === 'docs' && <DeploymentDocsView />}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation (Height 60px + Top 56px = 116px <= 15% on mobile) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-[60px] border-t border-[#162844] bg-[#081122]/95 backdrop-blur-md grid grid-cols-5 items-center">
        {primaryMobileNav.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`flex flex-col items-center justify-center min-h-[44px] gap-0.5 cursor-pointer ${
                active ? 'text-cyan-400' : 'text-slate-400'
              }`}
            >
              {item.icon}
              <span className="text-[10px] font-medium tracking-tight">{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          className={`flex flex-col items-center justify-center min-h-[44px] gap-0.5 cursor-pointer ${
            ['security', 'routers', 'admin', 'docs'].includes(activeTab)
              ? 'text-cyan-400'
              : 'text-slate-400'
          }`}
        >
          <Menu className="w-4 h-4" />
          <span className="text-[10px] font-medium tracking-tight">More</span>
        </button>
      </nav>

      {/* Mobile More Bottom Sheet */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end">
          <div className="w-full rounded-t-2xl border-t border-[#1E3254] bg-[#0B1528] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-white">More Sections</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {navItems.slice(4).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex items-center gap-2.5 rounded-lg border px-3.5 py-3 text-xs font-medium min-h-[44px] cursor-pointer ${
                    activeTab === item.id
                      ? 'border-cyan-500 bg-cyan-500/15 text-cyan-300'
                      : 'border-[#162844] bg-[#071020] text-slate-200'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
