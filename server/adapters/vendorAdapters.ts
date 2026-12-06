import net from 'node:net';
import {
  UNSUPPORTED_FEATURE_MESSAGE,
  type AdapterOperationResult,
  type ConnectedDevice,
  type ConnectionDiagnosticResult,
  type RouterBrand,
  type RouterCapabilities,
  type RouterCredentials,
  type RouterInfo,
  type SecurityAudit,
  type TrafficStats,
  type WifiSettings,
} from '../../src/types/router.ts';
import type { ConnectOutcome, IRouterAdapter } from './types.ts';

async function probeEndpoint(credentials: RouterCredentials): Promise<ConnectionDiagnosticResult> {
  const start = Date.now();
  const steps: ConnectionDiagnosticResult['steps'] = [];

  const tcp = await new Promise<{ open: boolean; latencyMs: number; detail: string }>((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(3500);
    socket.once('connect', () => {
      const latencyMs = Date.now() - start;
      socket.destroy();
      resolve({ open: true, latencyMs, detail: `TCP port ${credentials.port} accepted connection in ${latencyMs}ms.` });
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve({ open: false, latencyMs: Date.now() - start, detail: `TCP connection to ${credentials.ipAddress}:${credentials.port} timed out.` });
    });
    socket.once('error', (err) => {
      socket.destroy();
      resolve({ open: false, latencyMs: Date.now() - start, detail: `TCP error: ${err.message}` });
    });
    socket.connect(credentials.port, credentials.ipAddress);
  });

  steps.push({ step: 'TCP Reachability', passed: tcp.open, detail: tcp.detail });

  if (!tcp.open) {
    return {
      reachable: false,
      authenticated: false,
      latencyMs: tcp.latencyMs,
      status: 'unreachable',
      protocolTested: credentials.connectionMethod,
      summary: `${credentials.brand} target ${credentials.ipAddress}:${credentials.port} is unreachable from the server network.`,
      steps,
    };
  }

  if (credentials.connectionMethod === 'local_http' || credentials.connectionMethod === 'local_https' || credentials.connectionMethod === 'vendor_api') {
    const scheme = credentials.connectionMethod === 'local_https' ? 'https' : 'http';
    const url = `${scheme}://${credentials.ipAddress}:${credentials.port}/`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const res = await fetch(url, { method: 'GET', signal: controller.signal });
      const serverHeader = res.headers.get('server') ?? undefined;
      steps.push({
        step: 'HTTP Management Probe',
        passed: true,
        detail: `Responded HTTP ${res.status}${serverHeader ? ` (Server: ${serverHeader})` : ''}.`,
      });
      return {
        reachable: true,
        authenticated: false,
        latencyMs: tcp.latencyMs,
        status: 'unsupported',
        protocolTested: credentials.connectionMethod,
        httpStatus: res.status,
        detectedServerHeader: serverHeader,
        summary: `Management port responded HTTP ${res.status}. Automated login for this ${credentials.brand} firmware requires vendor-specific authentication not yet verified on this build.`,
        steps,
      };
    } catch (err) {
      steps.push({
        step: 'HTTP Management Probe',
        passed: false,
        detail: err instanceof Error ? err.message : String(err),
      });
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    reachable: true,
    authenticated: false,
    latencyMs: tcp.latencyMs,
    status: 'unsupported',
    protocolTested: credentials.connectionMethod,
    summary: `TCP port ${credentials.port} is open, but ${credentials.brand} ${credentials.connectionMethod} adapter execution is not yet verified for this firmware revision.`,
    steps,
  };
}

export class ModularVendorAdapter implements IRouterAdapter {
  readonly brand: RouterBrand;
  private readonly capabilities: RouterCapabilities;

  constructor(brand: RouterBrand, capabilities: RouterCapabilities) {
    this.brand = brand;
    this.capabilities = capabilities;
  }

  getCapabilities(): RouterCapabilities {
    return this.capabilities;
  }

  async runDiagnostics(credentials: RouterCredentials): Promise<ConnectionDiagnosticResult> {
    return probeEndpoint(credentials);
  }

  async connect(credentials: RouterCredentials): Promise<ConnectOutcome> {
    const diagnostic = await this.runDiagnostics(credentials);
    return {
      connected: false,
      message: diagnostic.summary,
      diagnostic,
    };
  }

  async disconnect(): Promise<AdapterOperationResult> {
    return { supported: true, success: true, message: 'Session closed.' };
  }

  async getRouterInfo(): Promise<AdapterOperationResult<RouterInfo>> {
    return { supported: false, success: false, message: UNSUPPORTED_FEATURE_MESSAGE };
  }

  async getConnectedDevices(): Promise<AdapterOperationResult<ConnectedDevice[]>> {
    return { supported: false, success: false, message: UNSUPPORTED_FEATURE_MESSAGE };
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

  async rebootRouter(): Promise<AdapterOperationResult> {
    return { supported: false, success: false, message: UNSUPPORTED_FEATURE_MESSAGE };
  }

  async updateAdminPassword(): Promise<AdapterOperationResult> {
    return { supported: false, success: false, message: UNSUPPORTED_FEATURE_MESSAGE };
  }

  async getSecurityAudit(): Promise<AdapterOperationResult<SecurityAudit>> {
    return { supported: false, success: false, message: UNSUPPORTED_FEATURE_MESSAGE };
  }
}
