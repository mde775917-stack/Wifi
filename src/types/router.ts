export type RouterBrand =
  | 'TP-Link'
  | 'Tenda'
  | 'Xiaomi'
  | 'Huawei'
  | 'ZTE'
  | 'D-Link'
  | 'ASUS'
  | 'Netgear'
  | 'MikroTik'
  | 'TOTOLINK'
  | 'Mercusys'
  | 'Nokia'
  | 'FiberHome'
  | 'Ubiquiti'
  | 'OpenWrt'
  | 'Other';

export type ConnectionMethod =
  | 'local_http'
  | 'local_https'
  | 'vendor_api'
  | 'openwrt_ubus'
  | 'mikrotik_rest'
  | 'ssh'
  | 'snmp';

export type RouterStatus = 'connected' | 'disconnected' | 'error' | 'unverified';

export const UNSUPPORTED_FEATURE_MESSAGE =
  'Your router model is not yet supported for this feature.';

export interface RouterCapabilities {
  supportsCpuRam: boolean;
  supportsDeviceBlock: boolean;
  supportsDeviceRename: boolean;
  supportsBandwidthLimit: boolean;
  supportsQos: boolean;
  supportsGuestWifi: boolean;
  supportsWpa3: boolean;
  supportsChannelConfig: boolean;
  supportsHideSsid: boolean;
  supportsFirewallView: boolean;
  supportsReboot: boolean;
  supportsPerDeviceTraffic: boolean;
  supportsAdminPasswordChange: boolean;
  supportedProtocols: ConnectionMethod[];
  integrationNote: string;
}

export interface BrandSupportProfile {
  brand: RouterBrand;
  popularModels: string[];
  defaultIp: string;
  defaultPort: number;
  recommendedMethod: ConnectionMethod;
  capabilities: RouterCapabilities;
  protocolSummary: string;
}

export interface RouterCredentials {
  brand: RouterBrand;
  model: string;
  ipAddress: string;
  port: number;
  connectionMethod: ConnectionMethod;
  username: string;
  password: string;
}

export interface RouterInfo {
  brand: RouterBrand;
  model: string;
  hardwareRevision?: string;
  firmwareVersion: string;
  ipAddress: string;
  wanIp?: string;
  gateway?: string;
  dnsServers: string[];
  uptimeSeconds: number;
  cpuUsagePercent: number | null;
  ramUsagePercent: number | null;
  ramTotalMb: number | null;
  ramUsedMb: number | null;
  temperatureC: number | null;
  connectedDeviceCount: number;
  connectionStatus: RouterStatus;
  activeProtocol: ConnectionMethod;
}

export type DeviceConnectionType = '2.4GHz' | '5GHz' | '6GHz' | 'Wired' | 'Guest';

export interface ConnectedDevice {
  id: string;
  name: string;
  ipAddress: string;
  macAddress: string;
  manufacturer: string;
  connectionType: DeviceConnectionType;
  online: boolean;
  blocked: boolean;
  signalStrengthDbm: number | null;
  uploadBytes: number;
  downloadBytes: number;
  currentUploadKbps: number;
  currentDownloadKbps: number;
  bandwidthLimitDownloadKbps: number | null;
  bandwidthLimitUploadKbps: number | null;
  connectedSince: string;
}

export type WifiSecurityMode = 'WPA2-PSK' | 'WPA3-SAE' | 'WPA2/WPA3-Mixed' | 'Open';

export interface WifiBandSettings {
  enabled: boolean;
  ssid: string;
  hidden: boolean;
  securityMode: WifiSecurityMode;
  channel: string;
  channelWidth: string;
  txPowerPercent: number;
}

export interface GuestWifiSettings {
  enabled: boolean;
  ssid: string;
  isolateClients: boolean;
  bandwidthCapMbps: number | null;
}

export interface WifiSettings {
  band24: WifiBandSettings;
  band5: WifiBandSettings;
  guest: GuestWifiSettings;
  wpsEnabled: boolean;
}

export interface WifiUpdatePayload {
  band24?: Partial<WifiBandSettings> & { password?: string };
  band5?: Partial<WifiBandSettings> & { password?: string };
  guest?: Partial<GuestWifiSettings> & { password?: string };
  wpsEnabled?: boolean;
}

export interface TrafficPoint {
  timestamp: string;
  downloadMbps: number;
  uploadMbps: number;
  latencyMs: number;
}

export interface DailyUsagePoint {
  label: string;
  downloadGb: number;
  uploadGb: number;
}

export interface TrafficStats {
  currentDownloadMbps: number;
  currentUploadMbps: number;
  totalDownloadGbToday: number;
  totalUploadGbToday: number;
  totalDownloadGbMonth: number;
  totalUploadGbMonth: number;
  qosEnabled: boolean;
  qosMode: string;
  liveSeries: TrafficPoint[];
  dailySeries: DailyUsagePoint[];
  monthlySeries: DailyUsagePoint[];
}

export interface SecurityNotification {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  description: string;
  remediation: string;
}

export interface SecurityAudit {
  firewallEnabled: boolean | null;
  remoteManagementEnabled: boolean | null;
  upnpEnabled: boolean | null;
  wirelessEncryptionStatus: 'strong' | 'moderate' | 'weak' | 'unknown';
  firmwareVersion: string;
  firmwareUpdateGuidance: string;
  unknownDeviceCount: number;
  notifications: SecurityNotification[];
}

export interface ConnectionDiagnosticResult {
  reachable: boolean;
  authenticated: boolean;
  latencyMs: number;
  status: 'reachable' | 'unreachable' | 'auth_failed' | 'unsupported';
  protocolTested: ConnectionMethod;
  httpStatus?: number;
  detectedServerHeader?: string;
  summary: string;
  steps: {
    step: string;
    passed: boolean;
    detail: string;
  }[];
}

export interface AdapterOperationResult<T = unknown> {
  supported: boolean;
  success: boolean;
  message: string;
  data?: T;
}

export interface SavedRouterProfile {
  id: string;
  ownerUid: string;
  customName: string;
  brand: RouterBrand;
  model: string;
  ipAddress: string;
  port: number;
  connectionMethod: ConnectionMethod;
  username: string;
  status: RouterStatus;
  firmwareVersion: string;
  supportedFeatures: string[];
  createdAt?: string;
  updatedAt?: string;
}
