import React, { useEffect, useState } from 'react';
import {
  Activity,
  History,
  Lock,
  RefreshCw,
  Save,
  Settings,
  ShieldAlert,
  Users,
} from 'lucide-react';
import {
  fetchAdminDashboardData,
  logActivity,
  saveAppSettings,
  updateUserRoleAndStatus,
  type ActivityLogItem,
  type AppSettingsRecord,
  type AppUserRole,
  type AppUserStatus,
  type DiagnosticItem,
  type LoginHistoryItem,
  type UserProfileRecord,
} from '../services/firestoreService';

interface AdminPanelViewProps {
  currentUser: UserProfileRecord | null;
  isSignedIn: boolean;
}

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({
  currentUser,
  isSignedIn,
}) => {
  const [subTab, setSubTab] = useState<'users' | 'logins' | 'activity' | 'diagnostics' | 'settings'>('activity');
  const [loading, setLoading] = useState(false);
  const [users, setUsers] = useState<UserProfileRecord[]>([]);
  const [logins, setLogins] = useState<LoginHistoryItem[]>([]);
  const [activities, setActivities] = useState<ActivityLogItem[]>([]);
  const [diagnostics, setDiagnostics] = useState<DiagnosticItem[]>([]);
  const [settings, setSettings] = useState<AppSettingsRecord>({
    id: 'global',
    sessionTimeoutMinutes: 30,
    enforceHttpsRouters: false,
    maxRoutersPerUser: 15,
    auditRetentionDays: 90,
    updatedBy: 'System',
  });
  const [feedback, setFeedback] = useState<string | null>(null);

  const isAdmin = currentUser?.role === 'admin';

  const loadData = async () => {
    if (!isSignedIn || !currentUser) return;
    setLoading(true);
    setFeedback(null);
    try {
      const data = await fetchAdminDashboardData(currentUser.uid, isAdmin);
      setUsers(data.users);
      setLogins(data.loginHistory);
      setActivities(data.activityLogs);
      setDiagnostics(data.diagnostics);
      setSettings(data.settings);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to load administration records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSignedIn, currentUser?.uid, isAdmin]);

  const handleRoleChange = async (target: UserProfileRecord, role: AppUserRole, status: AppUserStatus) => {
    if (!currentUser || !isAdmin) return;
    setFeedback(null);
    try {
      await updateUserRoleAndStatus(target.uid, role, status, currentUser.uid);
      await logActivity(
        currentUser.uid,
        currentUser.displayName,
        `Updated user role to ${role} (${status})`,
        target.displayName,
        'admin',
        'warning',
      );
      await loadData();
      setFeedback(`Updated access controls for ${target.displayName}.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to update user role.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !isAdmin) return;
    setFeedback(null);
    try {
      await saveAppSettings(currentUser.uid, {
        sessionTimeoutMinutes: settings.sessionTimeoutMinutes,
        enforceHttpsRouters: settings.enforceHttpsRouters,
        maxRoutersPerUser: settings.maxRoutersPerUser,
        auditRetentionDays: settings.auditRetentionDays,
      });
      await logActivity(
        currentUser.uid,
        currentUser.displayName,
        'Updated global application settings',
        'appSettings/global',
        'admin',
        'info',
      );
      setFeedback('Application settings saved.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to save application settings.');
    }
  };

  if (!isSignedIn || !currentUser) {
    return (
      <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-8 text-center space-y-3">
        <Lock className="w-8 h-8 text-cyan-400 mx-auto" />
        <h2 className="text-lg font-semibold text-white">Authentication Required</h2>
        <p className="text-sm text-slate-400 max-w-md mx-auto">
          Sign in with Google to view your personal activity logs, login history, diagnostics, or access application administration controls.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Router Isolation Guarantee Banner */}
      <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-white">
              Application Administration &amp; Audit Console
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Zero-trust isolation enforced: application administrators cannot view, query, or connect to another user&apos;s private routers or router credentials.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-[#1C3357] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-cyan-500/40 cursor-pointer self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Records
        </button>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B1528] border border-[#162844] overflow-x-auto">
        {isAdmin && (
          <button
            type="button"
            onClick={() => setSubTab('users')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
              subTab === 'users' ? 'bg-cyan-500 text-slate-950 font-semibold' : 'text-slate-300'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Users &amp; Roles
          </button>
        )}
        <button
          type="button"
          onClick={() => setSubTab('activity')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
            subTab === 'activity' ? 'bg-cyan-500 text-slate-950 font-semibold' : 'text-slate-300'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
          Activity Logs
        </button>
        <button
          type="button"
          onClick={() => setSubTab('logins')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
            subTab === 'logins' ? 'bg-cyan-500 text-slate-950 font-semibold' : 'text-slate-300'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          Login History
        </button>
        <button
          type="button"
          onClick={() => setSubTab('diagnostics')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
            subTab === 'diagnostics' ? 'bg-cyan-500 text-slate-950 font-semibold' : 'text-slate-300'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          Connection Diagnostics
        </button>
        <button
          type="button"
          onClick={() => setSubTab('settings')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
            subTab === 'settings' ? 'bg-cyan-500 text-slate-950 font-semibold' : 'text-slate-300'
          }`}
        >
          <Settings className="w-3.5 h-3.5" />
          App Settings
        </button>
      </div>

      {feedback && (
        <div className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-3 text-xs text-cyan-200">
          {feedback}
        </div>
      )}

      {/* Users & Roles */}
      {subTab === 'users' && isAdmin && (
        <div className="rounded-xl border border-[#162844] bg-[#0B1528] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#162844] text-xs text-slate-400">
                  <th className="py-3.5 px-4">User</th>
                  <th className="py-3.5 px-4">UID</th>
                  <th className="py-3.5 px-4">Role</th>
                  <th className="py-3.5 px-4">Account Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#12223C] text-sm">
                {users.map((u) => (
                  <tr key={u.uid}>
                    <td className="py-3 px-4 font-medium text-white">{u.displayName}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-400">{u.uid}</td>
                    <td className="py-3 px-4">
                      <select
                        value={u.role}
                        disabled={u.uid === currentUser.uid}
                        onChange={(e) =>
                          handleRoleChange(u, e.target.value as AppUserRole, u.status)
                        }
                        className="rounded-lg border border-[#1C3357] bg-[#060D1A] px-2.5 py-1.5 text-xs text-white disabled:opacity-60"
                      >
                        <option value="admin">admin</option>
                        <option value="operator">operator</option>
                        <option value="viewer">viewer</option>
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={u.status}
                        disabled={u.uid === currentUser.uid}
                        onChange={(e) =>
                          handleRoleChange(u, u.role, e.target.value as AppUserStatus)
                        }
                        className="rounded-lg border border-[#1C3357] bg-[#060D1A] px-2.5 py-1.5 text-xs text-white disabled:opacity-60"
                      >
                        <option value="active">active</option>
                        <option value="suspended">suspended</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Activity Logs */}
      {subTab === 'activity' && (
        <div className="rounded-xl border border-[#162844] bg-[#0B1528] divide-y divide-[#12223C]">
          {activities.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              No activity logs recorded yet.
            </div>
          ) : (
            activities.map((item) => (
              <div key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <div className="text-sm font-medium text-white">{item.action}</div>
                  <div className="text-slate-400 mt-0.5">
                    {item.actorName} · {item.category} · {item.target}
                  </div>
                </div>
                <div className="font-mono tabular-nums text-slate-400">
                  {new Date(item.timestamp).toLocaleString()}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Login History */}
      {subTab === 'logins' && (
        <div className="rounded-xl border border-[#162844] bg-[#0B1528] divide-y divide-[#12223C]">
          {logins.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              No login records found.
            </div>
          ) : (
            logins.map((item) => (
              <div key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <div className="text-sm font-medium text-white">
                    {item.displayName} · <span className="text-emerald-400">{item.status}</span>
                  </div>
                  <div className="text-slate-400 truncate max-w-xl mt-0.5">
                    {item.provider} · {item.userAgent}
                  </div>
                </div>
                <div className="font-mono tabular-nums text-slate-400">
                  {new Date(item.timestamp).toLocaleString()}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Connection Diagnostics History */}
      {subTab === 'diagnostics' && (
        <div className="rounded-xl border border-[#162844] bg-[#0B1528] divide-y divide-[#12223C]">
          {diagnostics.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              No diagnostic runs logged yet. Run a probe from the Router Connection Wizard.
            </div>
          ) : (
            diagnostics.map((d) => (
              <div key={d.id} className="p-4 space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">
                    {d.routerBrand} · {d.targetHost} ({d.protocol})
                  </span>
                  <span className="font-mono tabular-nums text-cyan-300">
                    {d.status} · {d.latencyMs} ms
                  </span>
                </div>
                <p className="text-slate-400">{d.summary}</p>
              </div>
            ))
          )}
        </div>
      )}

      {/* Application Settings */}
      {subTab === 'settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-4 max-w-2xl"
        >
          <h3 className="text-base font-semibold text-white">Global Application Settings</h3>
          {!isAdmin && (
            <p className="text-xs text-amber-300">
              Read-only view. Only application administrators can modify global settings.
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Router Session Timeout (minutes)
              </label>
              <input
                type="number"
                disabled={!isAdmin}
                min={5}
                max={1440}
                value={settings.sessionTimeoutMinutes}
                onChange={(e) =>
                  setSettings({ ...settings, sessionTimeoutMinutes: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2 text-sm text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Max Routers Per User</label>
              <input
                type="number"
                disabled={!isAdmin}
                min={1}
                max={100}
                value={settings.maxRoutersPerUser}
                onChange={(e) =>
                  setSettings({ ...settings, maxRoutersPerUser: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2 text-sm text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Audit Retention (days)</label>
              <input
                type="number"
                disabled={!isAdmin}
                min={7}
                max={365}
                value={settings.auditRetentionDays}
                onChange={(e) =>
                  setSettings({ ...settings, auditRetentionDays: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2 text-sm text-white font-mono"
              />
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                disabled={!isAdmin}
                checked={settings.enforceHttpsRouters}
                onChange={(e) =>
                  setSettings({ ...settings, enforceHttpsRouters: e.target.checked })
                }
                className="accent-cyan-500 w-4 h-4"
              />
              Prefer HTTPS / TLS for Router Connections
            </label>
          </div>

          {isAdmin && (
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Save Application Settings
            </button>
          )}
        </form>
      )}
    </div>
  );
};
