import React, { useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Gauge, Sliders } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  UNSUPPORTED_FEATURE_MESSAGE,
  type ConnectedDevice,
  type RouterCapabilities,
  type TrafficStats,
} from '../types/router';
import { UnsupportedNotice } from './UnsupportedNotice';

interface BandwidthViewProps {
  traffic: TrafficStats | null;
  devices: ConnectedDevice[];
  capabilities: RouterCapabilities;
  onSetBandwidthLimit: (
    device: ConnectedDevice,
    downloadKbps: number | null,
    uploadKbps: number | null,
  ) => Promise<void>;
}

export const BandwidthView: React.FC<BandwidthViewProps> = ({
  traffic,
  devices,
  capabilities,
  onSetBandwidthLimit,
}) => {
  const [period, setPeriod] = useState<'daily' | 'monthly'>('daily');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [capDlMbps, setCapDlMbps] = useState('50');
  const [capUlMbps, setCapUlMbps] = useState('20');
  const [notice, setNotice] = useState<string | null>(null);

  const chartData = traffic
    ? period === 'daily'
      ? traffic.dailySeries
      : traffic.monthlySeries
    : [];

  const handleApplyQuickCap = async (dev: ConnectedDevice) => {
    setNotice(null);
    if (!capabilities.supportsBandwidthLimit) {
      setNotice(UNSUPPORTED_FEATURE_MESSAGE);
      return;
    }
    const dl = capDlMbps.trim() ? Math.round(Number(capDlMbps) * 1000) : null;
    const ul = capUlMbps.trim() ? Math.round(Number(capUlMbps) * 1000) : null;
    await onSetBandwidthLimit(dev, dl, ul);
    setEditingId(null);
  };

  return (
    <div className="space-y-6">
      {/* Speed Summary + QoS */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Download Rate</span>
            <ArrowDownRight className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-white">
            {traffic ? `${traffic.currentDownloadMbps.toFixed(1)} Mbps` : 'Unavailable'}
          </div>
          <div className="text-xs text-slate-400 font-mono tabular-nums">
            {traffic ? `Month Total: ${traffic.totalDownloadGbMonth} GB` : UNSUPPORTED_FEATURE_MESSAGE}
          </div>
        </div>

        <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Upload Rate</span>
            <ArrowUpRight className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums text-white">
            {traffic ? `${traffic.currentUploadMbps.toFixed(1)} Mbps` : 'Unavailable'}
          </div>
          <div className="text-xs text-slate-400 font-mono tabular-nums">
            {traffic ? `Month Total: ${traffic.totalUploadGbMonth} GB` : UNSUPPORTED_FEATURE_MESSAGE}
          </div>
        </div>

        <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>QoS Engine</span>
            <Sliders className="w-4 h-4 text-emerald-400" />
          </div>
          {capabilities.supportsQos && traffic ? (
            <>
              <div className="text-lg font-semibold text-white">
                {traffic.qosEnabled ? 'Active' : 'Disabled'}
              </div>
              <div className="text-xs text-slate-400 truncate">{traffic.qosMode}</div>
            </>
          ) : (
            <div className="text-xs text-amber-300 pt-1">{UNSUPPORTED_FEATURE_MESSAGE}</div>
          )}
        </div>
      </div>

      {/* Daily / Monthly Usage Chart */}
      <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">
              Historical Data Consumption (GB)
            </h2>
            <p className="text-xs text-slate-400">
              Aggregate WAN download and upload volume across daily and monthly windows
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#060D1A] border border-[#162844]">
            <button
              type="button"
              onClick={() => setPeriod('daily')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                period === 'daily' ? 'bg-cyan-500 text-slate-950 font-semibold' : 'text-slate-300'
              }`}
            >
              Daily (7d)
            </button>
            <button
              type="button"
              onClick={() => setPeriod('monthly')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                period === 'monthly' ? 'bg-cyan-500 text-slate-950 font-semibold' : 'text-slate-300'
              }`}
            >
              Monthly (6m)
            </button>
          </div>
        </div>

        {chartData.length > 0 ? (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#162844" vertical={false} />
                <XAxis dataKey="label" stroke="#64748B" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748B" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#060D1A',
                    borderColor: '#1E3254',
                    borderRadius: '8px',
                    color: '#E6EDF7',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="downloadGb" name="Download (GB)" fill="#06B6D4" radius={[4, 4, 0, 0]} />
                <Bar dataKey="uploadGb" name="Upload (GB)" fill="#3B82F6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <UnsupportedNotice featureName="Daily & Monthly Traffic Charts" />
        )}
      </div>

      {/* Per-Device Bandwidth & Speed Limits */}
      <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">Per-Device Traffic &amp; Speed Limits</h2>
            <p className="text-xs text-slate-400">
              Monitor active client rates and enforce per-MAC download/upload caps where supported
            </p>
          </div>
          <Gauge className="w-5 h-5 text-cyan-400" />
        </div>

        {notice && <p className="text-xs text-amber-300">{notice}</p>}

        {!capabilities.supportsPerDeviceTraffic && !capabilities.supportsBandwidthLimit ? (
          <UnsupportedNotice
            featureName="Per-Device Bandwidth Shaping"
            detail={capabilities.integrationNote}
          />
        ) : (
          <div className="divide-y divide-[#12223C]">
            {devices.map((dev) => (
              <div
                key={dev.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-medium text-white">{dev.name}</div>
                  <div className="text-xs font-mono tabular-nums text-slate-400">
                    {dev.ipAddress} · {dev.connectionType}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <div className="text-xs font-mono tabular-nums text-slate-300">
                    {capabilities.supportsPerDeviceTraffic
                      ? `↓ ${(dev.currentDownloadKbps / 1000).toFixed(1)} Mbps · ↑ ${(
                          dev.currentUploadKbps / 1000
                        ).toFixed(1)} Mbps`
                      : 'Live rate unavailable'}
                  </div>

                  {capabilities.supportsBandwidthLimit ? (
                    editingId === dev.id ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          value={capDlMbps}
                          onChange={(e) => setCapDlMbps(e.target.value)}
                          className="w-20 rounded border border-[#1C3357] bg-[#060D1A] px-2 py-1 text-xs text-white font-mono"
                          placeholder="DL"
                        />
                        <input
                          type="number"
                          value={capUlMbps}
                          onChange={(e) => setCapUlMbps(e.target.value)}
                          className="w-20 rounded border border-[#1C3357] bg-[#060D1A] px-2 py-1 text-xs text-white font-mono"
                          placeholder="UL"
                        />
                        <button
                          type="button"
                          onClick={() => handleApplyQuickCap(dev)}
                          className="px-3 py-1 rounded bg-cyan-500 text-xs font-semibold text-slate-950 cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditingId(dev.id)}
                        className="px-3 py-1.5 rounded-lg border border-[#1C3357] text-xs font-medium text-cyan-300 hover:border-cyan-500/40 cursor-pointer"
                      >
                        {dev.bandwidthLimitDownloadKbps
                          ? `Cap: ${(dev.bandwidthLimitDownloadKbps / 1000).toFixed(0)}M`
                          : 'Set Speed Cap'}
                      </button>
                    )
                  ) : (
                    <span className="text-xs text-slate-500">Speed cap unsupported</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
