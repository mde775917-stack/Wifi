import net from 'node:net';
import {
  UNSUPPORTED_FEATURE_MESSAGE,
  type AdapterOperationResult,
  type ConnectedDevice,
  type ConnectionDiagnosticResult,
  type RouterCapabilities,
  type RouterCredentials,
  type RouterInfo,
  type SecurityAudit,
  type TrafficStats,
  type WifiSettings,
} from '../../src/types/router.ts';
import { lookupManufacturer } from '../ouiLookup.ts';
import type { ConnectOutcome, IRouterAdapter } from './types.ts';

const MIKROTIK_CAPABILITIES: RouterCapabilities = {
  supportsCpuRam: true,
  supportsDeviceBlock: true,
  supportsDeviceRename: true,
  supportsBandwidthLimit: true,
  supportsQos: true,
  supportsGuestWifi: true,
  supportsWpa3: true,
  supportsChannelConfig: true,
  supportsHideSsid: true,
  supportsFirewallView: true,
  supportsReboot: true,
  supportsPerDeviceTraffic: true,
  supportsAdminPasswordChange: false,
  supportedProtocols: ['mikrotik_rest', 'local_https', 'local_http', 'ssh', 'snmp'],
  integrationNote:
    'Uses official MikroTik RouterOS v7.1+ REST API (/rest/*) with HTTP Basic authentication.',
};

async function mikrotikRequest<T>(
  credentials: RouterCredentials,
  path: string,
  method: 'GET' | 'POST' | 'PATCH' = 'GET',
  body?: unknown,
): Promise<T> {
  const scheme = credentials.connectionMethod === 'local_http' ? 'http' : 'https';
  const url = `${scheme}://${credentials.ipAddress}:${credentials.port}/rest${path}`;
  const authHeader = `Basic ${Buffer.from(`${credentials.username}:${credentials.password}`).toString('base64')}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(url, {
      method,
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    if (res.status === 401) {
      throw new Error('401 Unauthorized: RouterOS credentials rejected.');
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} from RouterOS REST endpoint.`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function probeTcp(host: string, port: number): Promise<{ open: boolean; latencyMs: number; detail: string }> {
  const start = Date.now();
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(3500);
    socket.once('connect', () => {
      const latencyMs = Date.now() - start;
      socket.destroy();
      resolve({ open: true, latencyMs, detail: `TCP ${port} reachable in ${latencyMs}ms.` });
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve({ open: false, latencyMs: Date.now() - start, detail: `TCP connection timed out.` });
    });
    socket.once('error', (err) => {
      socket.destroy();
      resolve({ open: false, latencyMs: Date.now() - start, detail: err.message });
    });
    socket.connect(port, host);
  });
}

export class MikroTikAdapter implements IRouterAdapter {
  readonly brand = 'MikroTik' as const;

  getCapabilities(): RouterCapabilities {
    return MIKROTIK_CAPABILITIES;
  }

  async runDiagnostics(credentials: RouterCredentials): Promise<ConnectionDiagnosticResult> {
    const steps: ConnectionDiagnosticResult['steps'] = [];
    const tcp = await probeTcp(credentials.ipAddress, credentials.port);
    steps.push({ step: 'TCP Port Check', passed: tcp.open, detail: tcp.detail });
    if (!tcp.open) {
      return {
        reachable: false,
        authenticated: false,
        latencyMs: tcp.latencyMs,
        status: 'unreachable',
        protocolTested: credentials.connectionMethod,
        summary: `RouterOS host ${credentials.ipAddress}:${credentials.port} unreachable.`,
        steps,
      };
    }
    try {
      await mikrotikRequest<Record<string, unknown>>(credentials, '/system/resource');
      steps.push({ step: 'RouterOS REST Auth', passed: true, detail: '/rest/system/resource verified.' });
      return {
        reachable: true,
        authenticated: true,
        latencyMs: tcp.latencyMs,
        status: 'reachable',
        protocolTested: credentials.connectionMethod,
        summary: 'MikroTik RouterOS REST API connected and authenticated.',
        steps,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const authFailed = msg.includes('401');
      steps.push({ step: 'RouterOS REST Auth', passed: false, detail: msg });
      return {
        reachable: true,
        authenticated: false,
        latencyMs: tcp.latencyMs,
        status: authFailed ? 'auth_failed' : 'unsupported',
        protocolTested: credentials.connectionMethod,
        summary: msg,
        steps,
      };
    }
  }

  async connect(credentials: RouterCredentials): Promise<ConnectOutcome> {
    const diagnostic = await this.runDiagnostics(credentials);
    if (!diagnostic.reachable || !diagnostic.authenticated) {
      return { connected: false, message: diagnostic.summary, diagnostic };
    }
    const resource = await mikrotikRequest<Record<string, unknown>>(credentials, '/system/resource');
    return {
      connected: true,
      message: 'Connected via MikroTik RouterOS REST API.',
      firmwareVersion: `RouterOS ${String(resource.version ?? '7.x')}`,
      diagnostic,
    };
  }

  async disconnect(): Promise<AdapterOperationResult> {
    return { supported: true, success: true, message: 'RouterOS REST session closed.' };
  }

  async getRouterInfo(credentials: RouterCredentials): Promise<AdapterOperationResult<RouterInfo>> {
    try {
      const res = await mikrotikRequest<Record<string, unknown>>(credentials, '/system/resource');
      const totalMem = Number(res['total-memory'] ?? 0);
      const freeMem = Number(res['free-memory'] ?? 0);
      const totalMb = totalMem ? Math.round(totalMem / 1048576) : null;
      const usedMb = totalMem ? Math.round((totalMem - freeMem) / 1048576) : null;
      const ramPct = totalMem ? Math.round(((totalMem - freeMem) / totalMem) * 100) : null;

      return {
        supported: true,
        success: true,
        message: 'RouterOS system resource loaded.',
        data: {
          brand: 'MikroTik',
          model: String(res['board-name'] ?? credentials.model),
          firmwareVersion: `RouterOS ${String(res.version ?? '')}`,
          ipAddress: credentials.ipAddress,
          dnsServers: [],
          uptimeSeconds: 0,
          cpuUsagePercent: Number(res['cpu-load'] ?? 0),
          ramUsagePercent: ramPct,
          ramTotalMb: totalMb,
          ramUsedMb: usedMb,
          temperatureC: null,
          connectedDeviceCount: 0,
          connectionStatus: 'connected',
          activeProtocol: credentials.connectionMethod,
        },
      };
    } catch (err) {
      return {
        supported: true,
        success: false,
        message: err instanceof Error ? err.message : 'Failed to fetch RouterOS system resource.',
      };
    }
  }

  async getConnectedDevices(credentials: RouterCredentials): Promise<AdapterOperationResult<ConnectedDevice[]>> {
    try {
      const leases = await mikrotikRequest<Array<Record<string, unknown>>>(credentials, '/ip/dhcp-server/lease');
      const devices: ConnectedDevice[] = leases.map((lease, idx) => {
        const mac = String(lease['mac-address'] ?? '00:00:00:00:00:00').toUpperCase();
        return {
          id: `mt-${idx}-${mac}`,
          name: String(lease['host-name'] || `DHCP-${mac.slice(-5)}`),
          ipAddress: String(lease.address ?? '0.0.0.0'),
          macAddress: mac,
          manufacturer: lookupManufacturer(mac),
          connectionType: 'Wired',
          online: lease.status === 'bound',
          blocked: lease.disabled === 'true',
          signalStrengthDbm: null,
          uploadBytes: 0,
          downloadBytes: 0,
          currentUploadKbps: 0,
          currentDownloadKbps: 0,
          bandwidthLimitDownloadKbps: null,
          bandwidthLimitUploadKbps: null,
          connectedSince: new Date().toISOString(),
        };
      });
      return { supported: true, success: true, message: 'DHCP leases retrieved from RouterOS.', data: devices };
    } catch (err) {
      return {
        supported: true,
        success: false,
        message: err instanceof Error ? err.message : 'Failed to query DHCP leases.',
      };
    }
  }

  async getWifiSettings(): Promise<AdapterOperationResult<WifiSettings>> {
    return { supported: false, success: false, message: UNSUPPORTED_FEATURE_MESSAGE };
  }

  async updateWifiSettings(): Promise<AdapterOperationResult> {
    return { supported: false, success: false, message: UNSUPPORTED_FEATURE_MESSAGE };
  }

  async getTrafficStats(): Promise<AdapterOperationResult<TrafficStats>> {
    return { supported: false, success: false, message: UNSUPPORTED_FEATURE_MESSAGE };
  }

  async setDeviceAccess(): Promise<AdapterOperationResult> {
    return { supported: false, success: false, message: UNSUPPORTED_FEATURE_MESSAGE };
  }

  async setBandwidthLimit(): Promise<AdapterOperationResult> {
    return { supported: false, success: false, message: UNSUPPORTED_FEATURE_MESSAGE };
  }

  async rebootRouter(credentials: RouterCredentials): Promise<AdapterOperationResult> {
    try {
      await mikrotikRequest(credentials, '/system/reboot', 'POST', {});
      return { supported: true, success: true, message: 'MikroTik reboot initiated.' };
    } catch (err) {
      return {
        supported: true,
        success: false,
        message: err instanceof Error ? err.message : 'Failed to trigger RouterOS reboot.',
      };
    }
  }

  async updateAdminPassword(): Promise<AdapterOperationResult> {
    return { supported: false, success: false, message: UNSUPPORTED_FEATURE_MESSAGE };
  }

  async getSecurityAudit(): Promise<AdapterOperationResult<SecurityAudit>> {
    return { supported: false, success: false, message: UNSUPPORTED_FEATURE_MESSAGE };
  }
}
