import React, { useMemo, useState } from 'react';
import {
  Ban,
  Check,
  Edit3,
  Gauge,
  Info,
  Laptop,
  Search,
  ShieldCheck,
  Wifi,
  Cable,
  X,
} from 'lucide-react';
import {
  UNSUPPORTED_FEATURE_MESSAGE,
  type ConnectedDevice,
  type DeviceConnectionType,
  type RouterCapabilities,
} from '../types/router';

interface DevicesViewProps {
  devices: ConnectedDevice[];
  capabilities: RouterCapabilities;
  onToggleBlock: (device: ConnectedDevice) => Promise<void>;
  onRenameDevice: (device: ConnectedDevice, newName: string) => Promise<void>;
  onSetBandwidthLimit: (
    device: ConnectedDevice,
    downloadKbps: number | null,
    uploadKbps: number | null,
  ) => Promise<void>;
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(val >= 100 ? 0 : 1)} ${units[idx]}`;
}

export const DevicesView: React.FC<DevicesViewProps> = ({
  devices,
  capabilities,
  onToggleBlock,
  onRenameDevice,
  onSetBandwidthLimit,
}) => {
  const [search, setSearch] = useState('');
  const [bandFilter, setBandFilter] = useState<'all' | DeviceConnectionType | 'blocked'>('all');
  const [selectedDevice, setSelectedDevice] = useState<ConnectedDevice | null>(null);
  const [renamingDevice, setRenamingDevice] = useState<ConnectedDevice | null>(null);
  const [renameInput, setRenameInput] = useState('');
  const [limitingDevice, setLimitingDevice] = useState<ConnectedDevice | null>(null);
  const [dlMbpsInput, setDlMbpsInput] = useState('');
  const [ulMbpsInput, setUlMbpsInput] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return devices.filter((dev) => {
      if (bandFilter === 'blocked' && !dev.blocked) return false;
      if (bandFilter !== 'all' && bandFilter !== 'blocked' && dev.connectionType !== bandFilter) {
        return false;
      }
      if (!q) return true;
      return (
        dev.name.toLowerCase().includes(q) ||
        dev.ipAddress.toLowerCase().includes(q) ||
        dev.macAddress.toLowerCase().includes(q) ||
        dev.manufacturer.toLowerCase().includes(q)
      );
    });
  }, [devices, search, bandFilter]);

  const handleBlockClick = async (dev: ConnectedDevice) => {
    if (!capabilities.supportsDeviceBlock) {
      setFeedback(UNSUPPORTED_FEATURE_MESSAGE);
      return;
    }
    setBusyId(dev.id);
    setFeedback(null);
    try {
      await onToggleBlock(dev);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingDevice || !renameInput.trim()) return;
    setBusyId(renamingDevice.id);
    try {
      await onRenameDevice(renamingDevice, renameInput.trim());
      setRenamingDevice(null);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Rename failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveLimit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!limitingDevice) return;
    const dlKbps = dlMbpsInput.trim() ? Math.round(Number(dlMbpsInput) * 1000) : null;
    const ulKbps = ulMbpsInput.trim() ? Math.round(Number(ulMbpsInput) * 1000) : null;
    setBusyId(limitingDevice.id);
    try {
      await onSetBandwidthLimit(limitingDevice, dlKbps, ulKbps);
      setLimitingDevice(null);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to apply bandwidth limit.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search hostname, IP, MAC, or vendor..."
            className="w-full rounded-lg border border-[#162844] bg-[#0B1528] pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B1528] border border-[#162844] overflow-x-auto">
          {(['all', '5GHz', '2.4GHz', 'Wired', 'Guest', 'blocked'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setBandFilter(tab)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 min-h-[36px] transition-colors cursor-pointer ${
                bandFilter === tab
                  ? 'bg-cyan-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {tab === 'all' ? 'All Clients' : tab === 'blocked' ? 'Blocked' : tab}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200 flex items-center justify-between gap-3">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-amber-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Desktop Data Table */}
      <div className="hidden md:block rounded-xl border border-[#162844] bg-[#0B1528] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#162844] text-xs font-medium text-slate-400">
                <th className="py-3.5 px-4">Device &amp; Vendor</th>
                <th className="py-3.5 px-4">IP / MAC</th>
                <th className="py-3.5 px-4">Link</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Usage (Down / Up)</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#12223C] text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    No matching devices found on this router.
                  </td>
                </tr>
              ) : (
                filtered.map((dev) => (
                  <tr key={dev.id} className="hover:bg-[#0E1C35]/70 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-medium text-white">
                        <span>{dev.name}</span>
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">{dev.manufacturer}</div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs">
                      <div className="text-slate-200">{dev.ipAddress}</div>
                      <div className="text-slate-400 mt-0.5">{dev.macAddress}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-300">
                      <div className="inline-flex items-center gap-1.5">
                        {dev.connectionType === 'Wired' ? (
                          <Cable className="w-3.5 h-3.5 text-blue-400" />
                        ) : (
                          <Wifi className="w-3.5 h-3.5 text-cyan-400" />
                        )}
                        <span>{dev.connectionType}</span>
                        {dev.signalStrengthDbm !== null && (
                          <span className="text-slate-500 font-mono tabular-nums">
                            · {dev.signalStrengthDbm} dBm
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {dev.blocked ? (
                        <span className="text-rose-400 font-medium">Blocked</span>
                      ) : dev.online ? (
                        <span className="text-emerald-400 font-medium">Online</span>
                      ) : (
                        <span className="text-slate-400">Offline</span>
                      )}
                      {dev.bandwidthLimitDownloadKbps && (
                        <div className="text-[11px] font-mono tabular-nums text-amber-300 mt-0.5">
                          Cap {(dev.bandwidthLimitDownloadKbps / 1000).toFixed(1)} Mbps
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                      {capabilities.supportsPerDeviceTraffic ? (
                        <>
                          <div className="text-slate-200">{formatBytes(dev.downloadBytes)}</div>
                          <div className="text-slate-400 mt-0.5">{formatBytes(dev.uploadBytes)}</div>
                        </>
                      ) : (
                        <span className="text-slate-500">Not supported</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedDevice(dev)}
                          title="View device details"
                          className="p-2 rounded-lg border border-[#162844] text-slate-300 hover:text-white hover:border-cyan-500/40 cursor-pointer"
                        >
                          <Info className="w-4 h-4" />
                        </button>
                        {capabilities.supportsDeviceRename && (
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingDevice(dev);
                              setRenameInput(dev.name);
                            }}
                            title="Rename device"
                            className="p-2 rounded-lg border border-[#162844] text-slate-300 hover:text-white hover:border-cyan-500/40 cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        )}
                        {capabilities.supportsBandwidthLimit && (
                          <button
                            type="button"
                            onClick={() => {
                              setLimitingDevice(dev);
                              setDlMbpsInput(
                                dev.bandwidthLimitDownloadKbps
                                  ? String(dev.bandwidthLimitDownloadKbps / 1000)
                                  : '',
                              );
                              setUlMbpsInput(
                                dev.bandwidthLimitUploadKbps
                                  ? String(dev.bandwidthLimitUploadKbps / 1000)
                                  : '',
                              );
                            }}
                            title="Set bandwidth limit"
                            className="p-2 rounded-lg border border-[#162844] text-slate-300 hover:text-white hover:border-cyan-500/40 cursor-pointer"
                          >
                            <Gauge className="w-4 h-4" />
                          </button>
                        )}
                        {capabilities.supportsDeviceBlock && (
                          <button
                            type="button"
                            disabled={busyId === dev.id}
                            onClick={() => handleBlockClick(dev)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                              dev.blocked
                                ? 'border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10'
                                : 'border-rose-500/40 text-rose-300 hover:bg-rose-500/10'
                            }`}
                          >
                            {dev.blocked ? 'Unblock' : 'Block'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Touch Cards */}
      <div className="md:hidden space-y-3">
        {filtered.map((dev) => (
          <div
            key={dev.id}
            className="rounded-xl border border-[#162844] bg-[#0B1528] p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-semibold text-white text-sm">{dev.name}</div>
                <div className="text-xs text-slate-400">
                  {dev.manufacturer} · {dev.connectionType}
                </div>
              </div>
              <span
                className={`text-xs font-medium ${
                  dev.blocked ? 'text-rose-400' : dev.online ? 'text-emerald-400' : 'text-slate-400'
                }`}
              >
                {dev.blocked ? 'Blocked' : dev.online ? 'Online' : 'Offline'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums text-slate-300">
              <div>IP: {dev.ipAddress}</div>
              <div>MAC: {dev.macAddress}</div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSelectedDevice(dev)}
                className="flex-1 min-h-[44px] rounded-lg border border-[#162844] text-xs font-medium text-slate-200 cursor-pointer"
              >
                Details
              </button>
              {capabilities.supportsDeviceBlock && (
                <button
                  type="button"
                  disabled={busyId === dev.id}
                  onClick={() => handleBlockClick(dev)}
                  className="flex-1 min-h-[44px] rounded-lg border border-rose-500/40 text-xs font-medium text-rose-300 cursor-pointer"
                >
                  {dev.blocked ? 'Unblock' : 'Block'}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Device Details Modal */}
      {selectedDevice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-xl border border-[#1E3254] bg-[#0B1528] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Laptop className="w-5 h-5 text-cyan-400" />
                <h3 className="text-base font-semibold text-white">{selectedDevice.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDevice(null)}
                className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="text-slate-400">IPv4 Address</dt>
                <dd className="font-mono text-white mt-0.5">{selectedDevice.ipAddress}</dd>
              </div>
              <div>
                <dt className="text-slate-400">MAC Address</dt>
                <dd className="font-mono text-white mt-0.5">{selectedDevice.macAddress}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Manufacturer</dt>
                <dd className="text-slate-200 mt-0.5">{selectedDevice.manufacturer}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Connection Type</dt>
                <dd className="text-slate-200 mt-0.5">{selectedDevice.connectionType}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Signal RSSI</dt>
                <dd className="font-mono text-slate-200 mt-0.5">
                  {selectedDevice.signalStrengthDbm !== null
                    ? `${selectedDevice.signalStrengthDbm} dBm`
                    : 'Ethernet / N/A'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Connected Since</dt>
                <dd className="text-slate-200 mt-0.5">{selectedDevice.connectedSince}</dd>
              </div>
            </dl>
            <div className="pt-2 border-t border-[#162844] text-xs text-slate-400">
              {!capabilities.supportsBandwidthLimit && (
                <p className="text-amber-300">Bandwidth limiting: {UNSUPPORTED_FEATURE_MESSAGE}</p>
              )}
              {capabilities.supportsDeviceBlock && (
                <div className="flex items-center gap-2 text-emerald-400 mt-1">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Access control rules supported by active adapter</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Rename Modal */}
      {renamingDevice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSaveRename}
            className="w-full max-w-sm rounded-xl border border-[#1E3254] bg-[#0B1528] p-6 space-y-4"
          >
            <h3 className="text-base font-semibold text-white">Rename Device</h3>
            <input
              type="text"
              required
              maxLength={64}
              value={renameInput}
              onChange={(e) => setRenameInput(e.target.value)}
              className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2.5 text-sm text-white focus:outline-none focus:border-cyan-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenamingDevice(null)}
                className="px-4 py-2 rounded-lg border border-[#1C3357] text-xs font-medium text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === renamingDevice.id}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-cyan-500 text-xs font-semibold text-slate-950 hover:bg-cyan-400 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Save Name
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bandwidth Limit Modal */}
      {limitingDevice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSaveLimit}
            className="w-full max-w-sm rounded-xl border border-[#1E3254] bg-[#0B1528] p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Ban className="w-4 h-4 text-cyan-400" />
              <h3 className="text-base font-semibold text-white">
                Bandwidth Limit · {limitingDevice.name}
              </h3>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Download Cap (Mbps, leave blank for unlimited)
                </label>
                <input
                  type="number"
                  min={0.5}
                  max={10000}
                  step={0.5}
                  value={dlMbpsInput}
                  onChange={(e) => setDlMbpsInput(e.target.value)}
                  placeholder="e.g. 25"
                  className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2 text-sm text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Upload Cap (Mbps, leave blank for unlimited)
                </label>
                <input
                  type="number"
                  min={0.5}
                  max={10000}
                  step={0.5}
                  value={ulMbpsInput}
                  onChange={(e) => setUlMbpsInput(e.target.value)}
                  placeholder="e.g. 10"
                  className="w-full rounded-lg border border-[#1C3357] bg-[#060D1A] px-3 py-2 text-sm text-white font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLimitingDevice(null)}
                className="px-4 py-2 rounded-lg border border-[#1C3357] text-xs font-medium text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === limitingDevice.id}
                className="px-4 py-2 rounded-lg bg-cyan-500 text-xs font-semibold text-slate-950 hover:bg-cyan-400 cursor-pointer"
              >
                Apply Limit
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
