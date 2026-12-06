import { auth } from '../lib/firebase';
import type {
  AdapterOperationResult,
  BrandSupportProfile,
  ConnectedDevice,
  ConnectionDiagnosticResult,
  RouterCapabilities,
  RouterCredentials,
  RouterInfo,
  SecurityAudit,
  TrafficStats,
  WifiSettings,
  WifiUpdatePayload,
} from '../types/router';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in with Google before connecting to live routers.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function fetchAdapterCatalog(): Promise<BrandSupportProfile[]> {
  const res = await fetch('/api/adapters/catalog');
  if (!res.ok) throw new Error('Failed to load router adapter catalog.');
  const json = (await res.json()) as { brands: BrandSupportProfile[] };
  return json.brands;
}

export async function runRouterDiagnostics(
  credentials: RouterCredentials,
): Promise<{ diagnostic: ConnectionDiagnosticResult; capabilities: RouterCapabilities }> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/routers/diagnostics', {
    method: 'POST',
    headers,
    body: JSON.stringify(credentials),
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error || 'Diagnostic probe failed.');
  }
  return json;
}

export async function connectLiveRouter(
  routerId: string,
  credentials: RouterCredentials,
): Promise<{
  connected: boolean;
  sessionId?: string;
  message: string;
  firmwareVersion?: string;
  capabilities: RouterCapabilities;
  diagnostic: ConnectionDiagnosticResult;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/routers/connect', {
    method: 'POST',
    headers,
    body: JSON.stringify({ routerId, ...credentials }),
  });
  const json = await res.json();
  if (!res.ok && res.status !== 422) {
    throw new Error(json.error || json.message || 'Router connection failed.');
  }
  return json;
}

export async function disconnectLiveRouter(sessionId: string): Promise<void> {
  const headers = await getAuthHeaders();
  await fetch(`/api/routers/sessions/${encodeURIComponent(sessionId)}/disconnect`, {
    method: 'POST',
    headers,
  });
}

export async function fetchLiveTelemetry(sessionId: string): Promise<{
  capabilities: RouterCapabilities;
  info: AdapterOperationResult<RouterInfo>;
  devices: AdapterOperationResult<ConnectedDevice[]>;
  wifi: AdapterOperationResult<WifiSettings>;
  traffic: AdapterOperationResult<TrafficStats>;
  security: AdapterOperationResult<SecurityAudit>;
}> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/routers/sessions/${encodeURIComponent(sessionId)}/telemetry`, {
    headers,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || 'Failed to load router telemetry.');
  return json;
}

export async function updateLiveWifi(
  sessionId: string,
  payload: WifiUpdatePayload,
): Promise<AdapterOperationResult> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/routers/sessions/${encodeURIComponent(sessionId)}/wifi`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return (await res.json()) as AdapterOperationResult;
}

export async function setLiveDeviceAccess(
  sessionId: string,
  macAddress: string,
  blocked: boolean,
): Promise<AdapterOperationResult> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/routers/sessions/${encodeURIComponent(sessionId)}/devices/access`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ macAddress, blocked }),
  });
  return (await res.json()) as AdapterOperationResult;
}

export async function setLiveBandwidthLimit(
  sessionId: string,
  macAddress: string,
  downloadKbps: number | null,
  uploadKbps: number | null,
): Promise<AdapterOperationResult> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/routers/sessions/${encodeURIComponent(sessionId)}/devices/bandwidth`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ macAddress, downloadKbps, uploadKbps }),
  });
  return (await res.json()) as AdapterOperationResult;
}

export async function rebootLiveRouter(sessionId: string): Promise<AdapterOperationResult> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/routers/sessions/${encodeURIComponent(sessionId)}/reboot`, {
    method: 'POST',
    headers,
  });
  return (await res.json()) as AdapterOperationResult;
}

export async function updateLiveAdminPassword(
  sessionId: string,
  newPassword: string,
): Promise<AdapterOperationResult> {
  const headers = await getAuthHeaders();
  const res = await fetch(`/api/routers/sessions/${encodeURIComponent(sessionId)}/admin-password`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ newPassword }),
  });
  return (await res.json()) as AdapterOperationResult;
}
