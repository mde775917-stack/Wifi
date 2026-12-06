import type {
  AdapterOperationResult,
  BrandSupportProfile,
  ConnectedDevice,
  ConnectionDiagnosticResult,
  RouterBrand,
  RouterCapabilities,
  RouterCredentials,
  RouterInfo,
  SecurityAudit,
  TrafficStats,
  WifiSettings,
  WifiUpdatePayload,
} from '../../src/types/router.ts';

export interface ConnectOutcome {
  connected: boolean;
  message: string;
  ubusSid?: string;
  firmwareVersion?: string;
  diagnostic: ConnectionDiagnosticResult;
}

export interface IRouterAdapter {
  readonly brand: RouterBrand;
  connect(credentials: RouterCredentials): Promise<ConnectOutcome>;
  disconnect(credentials: RouterCredentials, ubusSid?: string): Promise<AdapterOperationResult>;
  getRouterInfo(credentials: RouterCredentials, ubusSid?: string): Promise<AdapterOperationResult<RouterInfo>>;
  getConnectedDevices(credentials: RouterCredentials, ubusSid?: string): Promise<AdapterOperationResult<ConnectedDevice[]>>;
  getWifiSettings(credentials: RouterCredentials, ubusSid?: string): Promise<AdapterOperationResult<WifiSettings>>;
  updateWifiSettings(
    credentials: RouterCredentials,
    payload: WifiUpdatePayload,
    ubusSid?: string,
  ): Promise<AdapterOperationResult>;
  getTrafficStats(credentials: RouterCredentials, ubusSid?: string): Promise<AdapterOperationResult<TrafficStats>>;
  setDeviceAccess(
    credentials: RouterCredentials,
    macAddress: string,
    blocked: boolean,
    ubusSid?: string,
  ): Promise<AdapterOperationResult>;
  setBandwidthLimit(
    credentials: RouterCredentials,
    macAddress: string,
    downloadKbps: number | null,
    uploadKbps: number | null,
    ubusSid?: string,
  ): Promise<AdapterOperationResult>;
  rebootRouter(credentials: RouterCredentials, ubusSid?: string): Promise<AdapterOperationResult>;
  updateAdminPassword(
    credentials: RouterCredentials,
    newPassword: string,
    ubusSid?: string,
  ): Promise<AdapterOperationResult>;
  getSecurityAudit(credentials: RouterCredentials, ubusSid?: string): Promise<AdapterOperationResult<SecurityAudit>>;
  getCapabilities(): RouterCapabilities;
  runDiagnostics(credentials: RouterCredentials): Promise<ConnectionDiagnosticResult>;
}

export type BrandCatalog = Record<RouterBrand, BrandSupportProfile>;
