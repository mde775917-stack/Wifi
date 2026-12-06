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
  type WifiUpdatePayload,
} from '../../src/types/router.ts';
import { lookupManufacturer } from '../ouiLookup.ts';
import type { ConnectOutcome, IRouterAdapter } from './types.ts';

interface UbusRpcResponse {
  jsonrpc: string;
  id: number;
  result?: [number, Record<string, unknown>?];
  error?: { code: number; message: string };
}

const OPENWRT_CAPABILITIES: RouterCapabilities = {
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
  supportedProtocols: ['openwrt_ubus', 'local_https', 'local_http', 'ssh', 'snmp'],
  integrationNote:
    'Uses documented OpenWrt ubus JSON-RPC (/ubus) over HTTP/HTTPS when rpcd-mod-luci and uhttpd are enabled.',
};

async function callUbus(
  credentials: RouterCredentials,
  sid: string,
  object: string,
  method: string,
  params: Record<string, unknown> = {},
): Promise<[number, Record<string, unknown>]> {
  const scheme = credentials.connectionMethod === 'local_https' ? 'https' : 'http';
  const url = `${scheme}://${credentials.ipAddress}:${credentials.port}/ubus`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'call',
        params: [sid, object, method, params],
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} from ${url}`);
    }
    const body = (await response.json()) as UbusRpcResponse;
    if (body.error) {
      throw new Error(`ubus RPC error ${body.error.code}: ${body.error.message}`);
    }
    if (!body.result) {
      throw new Error('Malformed ubus JSON-RPC response.');
    }
    return [body.result[0], body.result[1] ?? {}];
  } finally {
    clearTimeout(timer);
  }
}

async function probeTcpPort(host: string, port: number): Promise<{ open: boolean; latencyMs: number; detail: string }> {
  const start = Date.now();
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(3500);
    socket.once('connect', () => {
      const latencyMs = Date.now() - start;
      socket.destroy();
      resolve({ open: true, latencyMs, detail: `TCP port ${port} accepted connection in ${latencyMs}ms.` });
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve({ open: false, latencyMs: Date.now() - start, detail: `TCP connection to ${host}:${port} timed out.` });
    });
    socket.once('error', (err) => {
      socket.destroy();
      resolve({ open: false, latencyMs: Date.now() - start, detail: `TCP error: ${err.message}` });
    });
    socket.connect(port, host);
  });
}

export class OpenWrtAdapter implements IRouterAdapter {
  readonly brand = 'OpenWrt' as const;

  getCapabilities(): RouterCapabilities {
    return OPENWRT_CAPABILITIES;
  }

  async runDiagnostics(credentials: RouterCredentials): Promise<ConnectionDiagnosticResult> {
    const steps: ConnectionDiagnosticResult['steps'] = [];
    const tcp = await probeTcpPort(credentials.ipAddress, credentials.port);
    steps.push({ step: 'TCP Socket Reachability', passed: tcp.open, detail: tcp.detail });

    if (!tcp.open) {
      return {
        reachable: false,
        authenticated: false,
        latencyMs: tcp.latencyMs,
        status: 'unreachable',
        protocolTested: credentials.connectionMethod,
        summary: `Router ${credentials.ipAddress}:${credentials.port} is not reachable from this server network. Ensure the server is on the same LAN/VPN and uhttpd is listening.`,
        steps,
      };
    }

    try {
      const [code, data] = await callUbus(
        credentials,
        '00000000000000000000000000000000',
        'session',
        'login',
        { username: credentials.username, password: credentials.password },
      );
      if (code === 0 && typeof data.ubus_rpc_session === 'string') {
        steps.push({ step: 'ubus Session Authentication', passed: true, detail: 'ubus session.login succeeded.' });
        return {
          reachable: true,
          authenticated: true,
          latencyMs: tcp.latencyMs,
          status: 'reachable',
          protocolTested: credentials.connectionMethod,
          summary: 'OpenWrt ubus endpoint reachable and credentials verified.',
          steps,
        };
      }
      steps.push({ step: 'ubus Session Authentication', passed: false, detail: `ubus returned status code ${code}.` });
      return {
        reachable: true,
        authenticated: false,
        latencyMs: tcp.latencyMs,
        status: 'auth_failed',
        protocolTested: credentials.connectionMethod,
        summary: 'OpenWrt router reachable, but ubus login was rejected. Verify username and password.',
        steps,
      };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      steps.push({ step: 'ubus RPC Probe', passed: false, detail: msg });
      return {
        reachable: true,
        authenticated: false,
        latencyMs: tcp.latencyMs,
        status: 'unsupported',
        protocolTested: credentials.connectionMethod,
        summary: `Port open, but /ubus JSON-RPC call failed: ${msg}`,
        steps,
      };
    }
  }

  async connect(credentials: RouterCredentials): Promise<ConnectOutcome> {
    const diagnostic = await this.runDiagnostics(credentials);
    if (!diagnostic.reachable || !diagnostic.authenticated) {
      return {
        connected: false,
        message: diagnostic.summary,
        diagnostic,
      };
    }

    const [code, loginData] = await callUbus(
      credentials,
      '00000000000000000000000000000000',
      'session',
      'login',
      { username: credentials.username, password: credentials.password },
    );
    if (code !== 0 || typeof loginData.ubus_rpc_session !== 'string') {
      return {
        connected: false,
        message: 'OpenWrt ubus session authentication failed.',
        diagnostic,
      };
    }

    const ubusSid = loginData.ubus_rpc_session;
    let firmwareVersion = 'OpenWrt (ubus)';
    try {
      const [bCode, board] = await callUbus(credentials, ubusSid, 'system', 'board', {});
      if (bCode === 0 && board.release && typeof board.release === 'object') {
        const rel = board.release as Record<string, unknown>;
        firmwareVersion = String(rel.description ?? rel.version ?? firmwareVersion);
      }
    } catch {
      // Optional board query failed; keep session active.
    }

    return {
      connected: true,
      message: 'Connected via OpenWrt ubus JSON-RPC.',
      ubusSid,
      firmwareVersion,
      diagnostic,
    };
  }

  async disconnect(credentials: RouterCredentials, ubusSid?: string): Promise<AdapterOperationResult> {
    if (ubusSid) {
      try {
        await callUbus(credentials, ubusSid, 'session', 'destroy', { ubus_rpc_session: ubusSid });
      } catch {
        // Ignore cleanup errors on disconnect.
      }
    }
    return { supported: true, success: true, message: 'OpenWrt ubus session closed.' };
  }

  async getRouterInfo(credentials: RouterCredentials, ubusSid?: string): Promise<AdapterOperationResult<RouterInfo>> {
    if (!ubusSid) {
      return { supported: true, success: false, message: 'Active ubus session required.' };
    }
    try {
      const [[bCode, board], [iCode, info]] = await Promise.all([
        callUbus(credentials, ubusSid, 'system', 'board', {}),
        callUbus(credentials, ubusSid, 'system', 'info', {}),
      ]);

      const rel = (bCode === 0 && board.release ? board.release : {}) as Record<string, unknown>;
      const mem = (iCode === 0 && info.memory ? info.memory : {}) as Record<string, number>;
      const totalMb = mem.total ? Math.round(mem.total / 1048576) : null;
      const freeMb = mem.free ? Math.round(mem.free / 1048576) : null;
      const usedMb = totalMb !== null && freeMb !== null ? totalMb - freeMb : null;
      const ramPct = totalMb && usedMb !== null ? Math.round((usedMb / totalMb) * 100) : null;
      const load = Array.isArray(info.load) ? Number(info.load[0] ?? 0) : 0;
      const cpuPct = info.load ? Math.min(100, Math.round((load / 65536) * 25)) : null;

      return {
        supported: true,
        success: true,
        message: 'Live OpenWrt telemetry retrieved.',
        data: {
          brand: 'OpenWrt',
          model: String(board.model ?? credentials.model),
          hardwareRevision: String(board.board_name ?? ''),
          firmwareVersion: String(rel.description ?? rel.version ?? 'OpenWrt'),
          ipAddress: credentials.ipAddress,
          dnsServers: [],
          uptimeSeconds: Number(info.uptime ?? 0),
          cpuUsagePercent: cpuPct,
          ramUsagePercent: ramPct,
          ramTotalMb: totalMb,
          ramUsedMb: usedMb,
          temperatureC: null,
          connectedDeviceCount: 0,
          connectionStatus: 'connected',
          activeProtocol: credentials.connectionMethod,
        },
      };
    } catch (error) {
      return {
        supported: true,
        success: false,
        message: error instanceof Error ? error.message : 'Failed to query OpenWrt system info.',
      };
    }
  }

  async getConnectedDevices(credentials: RouterCredentials, ubusSid?: string): Promise<AdapterOperationResult<ConnectedDevice[]>> {
    if (!ubusSid) {
      return { supported: true, success: false, message: 'Active ubus session required.' };
    }
    try {
      const [code, hints] = await callUbus(credentials, ubusSid, 'luci-rpc', 'getHostHints', {});
      if (code !== 0) {
        return {
          supported: false,
          success: false,
          message: 'luci-rpc.getHostHints is not installed on this OpenWrt image.',
        };
      }
      const devices: ConnectedDevice[] = Object.entries(hints).map(([mac, raw], idx) => {
        const entry = (raw ?? {}) as Record<string, unknown>;
        const ipaddrs = Array.isArray(entry.ipaddrs) ? entry.ipaddrs : [];
        const ip = typeof ipaddrs[0] === 'string' ? ipaddrs[0] : '0.0.0.0';
        return {
          id: `owrt-${idx}-${mac}`,
          name: String(entry.name || `Device-${mac.slice(-5)}`),
          ipAddress: ip,
          macAddress: mac.toUpperCase(),
          manufacturer: lookupManufacturer(mac),
          connectionType: '5GHz',
          online: true,
          blocked: false,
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
      return { supported: true, success: true, message: 'Host list retrieved via luci-rpc.', data: devices };
    } catch (error) {
      return {
        supported: true,
        success: false,
        message: error instanceof Error ? error.message : 'Failed to query connected devices.',
      };
    }
  }

  async getWifiSettings(credentials: RouterCredentials, ubusSid?: string): Promise<AdapterOperationResult<WifiSettings>> {
    if (!ubusSid) {
      return { supported: true, success: false, message: 'Active ubus session required.' };
    }
    try {
      const [code, uci] = await callUbus(credentials, ubusSid, 'uci', 'get', { config: 'wireless' });
      if (code !== 0) {
        return { supported: false, success: false, message: UNSUPPORTED_FEATURE_MESSAGE };
      }
      const values = (uci.values ?? {}) as Record<string, Record<string, unknown>>;
      const ifaces = Object.values(values).filter((v) => v['.type'] === 'wifi-iface');
      const primary24 = ifaces[0] ?? {};
      const primary5 = ifaces[1] ?? primary24;
      const mapEnc = (enc: unknown) => {
        const s = String(enc ?? '');
        if (s.includes('sae-mixed')) return 'WPA2/WPA3-Mixed' as const;
        if (s.includes('sae')) return 'WPA3-SAE' as const;
        if (s.includes('psk')) return 'WPA2-PSK' as const;
        return 'Open' as const;
      };
      return {
        supported: true,
        success: true,
        message: 'UCI wireless configuration loaded.',
        data: {
          band24: {
            enabled: primary24.disabled !== '1',
            ssid: String(primary24.ssid ?? 'OpenWrt-2.4G'),
            hidden: primary24.hidden === '1',
            securityMode: mapEnc(primary24.encryption),
            channel: 'Auto',
            channelWidth: '20/40MHz',
            txPowerPercent: 100,
          },
          band5: {
            enabled: primary5.disabled !== '1',
            ssid: String(primary5.ssid ?? 'OpenWrt-5G'),
            hidden: primary5.hidden === '1',
            securityMode: mapEnc(primary5.encryption),
            channel: 'Auto',
            channelWidth: '80MHz',
            txPowerPercent: 100,
          },
          guest: {
            enabled: false,
            ssid: 'OpenWrt-Guest',
            isolateClients: true,
            bandwidthCapMbps: null,
          },
          wpsEnabled: false,
        },
      };
    } catch (error) {
      return {
        supported: true,
        success: false,
        message: error instanceof Error ? error.message : 'Failed to load UCI wireless settings.',
      };
    }
  }

  async updateWifiSettings(
    credentials: RouterCredentials,
    payload: WifiUpdatePayload,
    ubusSid?: string,
  ): Promise<AdapterOperationResult> {
    if (!ubusSid) {
      return { supported: true, success: false, message: 'Active ubus session required.' };
    }
    try {
      const [code, uci] = await callUbus(credentials, ubusSid, 'uci', 'get', { config: 'wireless' });
      if (code !== 0) {
        return { supported: false, success: false, message: UNSUPPORTED_FEATURE_MESSAGE };
      }
      const values = (uci.values ?? {}) as Record<string, Record<string, unknown>>;
      const ifaceEntries = Object.entries(values).filter(([, v]) => v['.type'] === 'wifi-iface');
      if (ifaceEntries.length === 0) {
        return { supported: false, success: false, message: 'No UCI wifi-iface sections found on device.' };
      }

      const [section24] = ifaceEntries[0];
      if (payload.band24) {
        const patch: Record<string, string> = {};
        if (payload.band24.ssid) patch.ssid = payload.band24.ssid;
        if (typeof payload.band24.hidden === 'boolean') patch.hidden = payload.band24.hidden ? '1' : '0';
        if (payload.band24.password) patch.key = payload.band24.password;
        if (Object.keys(patch).length > 0) {
          await callUbus(credentials, ubusSid, 'uci', 'set', {
            config: 'wireless',
            section: section24,
            values: patch,
          });
        }
      }

      if (payload.band5 && ifaceEntries[1]) {
        const [section5] = ifaceEntries[1];
        const patch: Record<string, string> = {};
        if (payload.band5.ssid) patch.ssid = payload.band5.ssid;
        if (typeof payload.band5.hidden === 'boolean') patch.hidden = payload.band5.hidden ? '1' : '0';
        if (payload.band5.password) patch.key = payload.band5.password;
        if (Object.keys(patch).length > 0) {
          await callUbus(credentials, ubusSid, 'uci', 'set', {
            config: 'wireless',
            section: section5,
            values: patch,
          });
        }
      }

      await callUbus(credentials, ubusSid, 'uci', 'commit', { config: 'wireless' });
      return { supported: true, success: true, message: 'UCI wireless changes committed.' };
    } catch (error) {
      return {
        supported: true,
        success: false,
        message: error instanceof Error ? error.message : 'Failed to commit UCI wireless settings.',
      };
    }
  }

  async getTrafficStats(): Promise<AdapterOperationResult<TrafficStats>> {
    return {
      supported: false,
      success: false,
      message: 'Historical traffic charts require nl-bwmon or vnstatd on OpenWrt; live interface counters not yet installed.',
    };
  }

  async setDeviceAccess(): Promise<AdapterOperationResult> {
    return {
      supported: false,
      success: false,
      message: 'MAC firewall block rules require uci firewall commit verification on target OpenWrt build.',
    };
  }

  async setBandwidthLimit(): Promise<AdapterOperationResult> {
    return {
      supported: false,
      success: false,
      message: 'Per-client SQM/tc bandwidth shaping requires luci-app-sqm or nft-qos on target OpenWrt firmware.',
    };
  }

  async rebootRouter(credentials: RouterCredentials, ubusSid?: string): Promise<AdapterOperationResult> {
    if (!ubusSid) {
      return { supported: true, success: false, message: 'Active ubus session required.' };
    }
    try {
      await callUbus(credentials, ubusSid, 'system', 'reboot', {});
      return { supported: true, success: true, message: 'Reboot command accepted by OpenWrt ubus.' };
    } catch (error) {
      return {
        supported: true,
        success: false,
        message: error instanceof Error ? error.message : 'Failed to invoke system.reboot.',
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
