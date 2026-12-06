import React from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Cpu,
  HardDrive,
  Laptop,
  Router,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  UNSUPPORTED_FEATURE_MESSAGE,
  type RouterCapabilities,
  type RouterInfo,
  type TrafficStats,
} from '../types/router';
import { UnsupportedNotice } from './UnsupportedNotice';

interface DashboardViewProps {
  routerInfo: RouterInfo | null;
  capabilities: RouterCapabilities;
  traffic: TrafficStats | null;
  deviceCount: number;
  onNavigate: (tab: 'devices' | 'wifi' | 'bandwidth' | 'security' | 'routers') => void;
}

function formatUptime(seconds: number): string {
  if (!seconds) return 'Unavailable';
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  return `${days}d ${hours}h ${mins}m`;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  routerInfo,
  capabilities,
  traffic,
  deviceCount,
  onNavigate,
}) => {
  if (!routerInfo) {
    return (
      <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-8 text-center space-y-4">
        <Router className="w-10 h-10 text-cyan-400 mx-auto" />
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-white">No Active Router Session</h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Connect to a compatible router using the Router Connection Wizard to view live hardware telemetry and manage your network.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('routers')}
          className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 transition-colors cursor-pointer"
        >
          Open Router Manager
        </button>
      </div>
    );
  }

  const capabilityRows: Array<{ label: string; supported: boolean }> = [
    { label: 'CPU & RAM Telemetry', supported: capabilities.supportsCpuRam },
    { label: 'Device Block / Unblock', supported: capabilities.supportsDeviceBlock },
    { label: 'Per-Device Speed Limits', supported: capabilities.supportsBandwidthLimit },
    { label: 'QoS Traffic Shaping', supported: capabilities.supportsQos },
    { label: 'Guest WiFi Isolation', supported: capabilities.supportsGuestWifi },
    { label: 'WPA3-SAE Security', supported: capabilities.supportsWpa3 },
    { label: 'Per-Device Traffic Stats', supported: capabilities.supportsPerDeviceTraffic },
    { label: 'Remote Reboot', supported: capabilities.supportsReboot },
  ];

  return (
    <div className="space-y-6">
      {/* Top KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Router Link</span>
            <Router className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xl font-semibold text-white capitalize">
              {routerInfo.connectionStatus}
            </span>
            <span className="text-xs font-mono tabular-nums text-emerald-400">
              {routerInfo.activeProtocol}
            </span>
          </div>
          <div className="text-xs text-slate-400 truncate font-mono tabular-nums">
            {routerInfo.brand} {routerInfo.model} · {routerInfo.ipAddress}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('devices')}
          className="text-left rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-3 hover:border-cyan-500/40 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Connected Devices</span>
            <Laptop className="w-4 h-4 text-blue-400" />
          </div>
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-bold font-mono tabular-nums text-white">
              {deviceCount}
            </span>
            <span className="text-xs text-cyan-400">View Devices</span>
          </div>
          <div className="text-xs text-slate-400">
            Active wireless &amp; wired clients
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('bandwidth')}
          className="text-left rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-3 hover:border-cyan-500/40 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Live Throughput</span>
            <Activity className="w-4 h-4 text-cyan-400" />
          </div>
          {traffic ? (
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-1">
                <ArrowDownRight className="w-4 h-4 text-cyan-400" />
                <span className="text-lg font-bold font-mono tabular-nums text-white">
                  {traffic.currentDownloadMbps.toFixed(1)}
                </span>
                <span className="text-xs text-slate-400">Mbps</span>
              </div>
              <div className="flex items-center gap-1">
                <ArrowUpRight className="w-4 h-4 text-blue-400" />
                <span className="text-lg font-bold font-mono tabular-nums text-white">
                  {traffic.currentUploadMbps.toFixed(1)}
                </span>
                <span className="text-xs text-slate-400">Mbps</span>
              </div>
            </div>
          ) : (
            <div className="text-sm text-amber-300">Unavailable on model</div>
          )}
          <div className="text-xs text-slate-400 font-mono tabular-nums">
            {traffic
              ? `Today: ${traffic.totalDownloadGbToday} GB down · ${traffic.totalUploadGbToday} GB up`
              : UNSUPPORTED_FEATURE_MESSAGE}
          </div>
        </button>

        <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Network Uptime</span>
            <Clock className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-xl font-bold font-mono tabular-nums text-white">
            {formatUptime(routerInfo.uptimeSeconds)}
          </div>
          <div className="text-xs text-slate-400 font-mono truncate">
            FW {routerInfo.firmwareVersion}
          </div>
        </div>
      </div>

      {/* Main Analytics + Hardware Telemetry Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        <div className="lg:col-span-2 rounded-xl border border-[#162844] bg-[#0B1528] p-5 flex flex-col justify-between space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-white">
                Live Network Activity
              </h2>
              <p className="text-xs text-slate-400">
                Real-time download and upload throughput across active WAN/LAN interfaces
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-cyan-400" />
                Download (Mbps)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-blue-500" />
                Upload (Mbps)
              </span>
            </div>
          </div>

          {traffic && traffic.liveSeries.length > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={traffic.liveSeries} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="dlGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#06B6D4" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="ulGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#162844" vertical={false} />
                  <XAxis dataKey="timestamp" stroke="#64748B" fontSize={12} tickLine={false} axisLine={false} />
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
                  <Area
                    type="monotone"
                    dataKey="downloadMbps"
                    name="Download Mbps"
                    stroke="#06B6D4"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#dlGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="uploadMbps"
                    name="Upload Mbps"
                    stroke="#3B82F6"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#ulGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <UnsupportedNotice
              featureName="Live Throughput Time-Series"
              detail="This router adapter does not stream historical traffic counters without vnstatd or SNMP polling."
            />
          )}
        </div>

        {/* CPU & RAM Monitoring Card */}
        <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-white">Hardware Telemetry</h2>
            <p className="text-xs text-slate-400">Processor, memory &amp; thermal load</p>
          </div>

          {capabilities.supportsCpuRam && routerInfo.cpuUsagePercent !== null ? (
            <div className="space-y-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="inline-flex items-center gap-2 text-slate-300">
                    <Cpu className="w-4 h-4 text-cyan-400" />
                    CPU Utilization
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-white">
                    {routerInfo.cpuUsagePercent}%
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#060D1A] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-cyan-400 transition-all"
                    style={{ width: `${Math.min(100, routerInfo.cpuUsagePercent)}%` }}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="inline-flex items-center gap-2 text-slate-300">
                    <HardDrive className="w-4 h-4 text-blue-400" />
                    RAM Utilization
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-white">
                    {routerInfo.ramUsagePercent ?? 0}%
                    {routerInfo.ramUsedMb !== null && routerInfo.ramTotalMb !== null
                      ? ` (${routerInfo.ramUsedMb}/${routerInfo.ramTotalMb} MB)`
                      : ''}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#060D1A] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-blue-500 transition-all"
                    style={{ width: `${Math.min(100, routerInfo.ramUsagePercent ?? 0)}%` }}
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-[#162844] grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-slate-400">SoC Temperature</div>
                  <div className="font-mono tabular-nums text-sm font-semibold text-white mt-0.5">
                    {routerInfo.temperatureC !== null ? `${routerInfo.temperatureC}°C` : 'N/A'}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">WAN Address</div>
                  <div className="font-mono tabular-nums text-sm font-semibold text-white mt-0.5 truncate">
                    {routerInfo.wanIp || 'DHCP Auto'}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <UnsupportedNotice
              featureName="CPU & RAM Telemetry"
              detail={capabilities.integrationNote}
            />
          )}
        </div>
      </div>

      {/* Router Information & Adapter Capability Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Router Hardware Information</h2>
            <button
              type="button"
              onClick={() => onNavigate('security')}
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Security Audit
            </button>
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <div>
              <dt className="text-xs text-slate-400">Brand &amp; Model</dt>
              <dd className="font-medium text-white mt-0.5">
                {routerInfo.brand} {routerInfo.model}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Firmware Version</dt>
              <dd className="font-mono text-xs text-slate-200 mt-1">{routerInfo.firmwareVersion}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Management LAN IP</dt>
              <dd className="font-mono tabular-nums text-white mt-0.5">{routerInfo.ipAddress}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Active Adapter Protocol</dt>
              <dd className="font-mono text-xs text-cyan-300 mt-1">{routerInfo.activeProtocol}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Gateway IP</dt>
              <dd className="font-mono tabular-nums text-slate-200 mt-0.5">
                {routerInfo.gateway || 'Auto'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">DNS Resolvers</dt>
              <dd className="font-mono tabular-nums text-slate-200 mt-0.5">
                {routerInfo.dnsServers.length ? routerInfo.dnsServers.join(', ') : 'ISP Default'}
              </dd>
            </div>
          </dl>
        </div>

        <div className="rounded-xl border border-[#162844] bg-[#0B1528] p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-white">Detected Capability Matrix</h2>
            <p className="text-xs text-slate-400">{capabilities.integrationNote}</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {capabilityRows.map((cap) => (
              <div
                key={cap.label}
                className="flex items-center justify-between rounded-lg border border-[#162844] bg-[#071020] px-3 py-2 text-xs"
              >
                <span className="text-slate-200">{cap.label}</span>
                {cap.supported ? (
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Supported
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-slate-500 font-medium">
                    <XCircle className="w-3.5 h-3.5" />
                    Unsupported
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
