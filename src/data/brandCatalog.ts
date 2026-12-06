import type { BrandSupportProfile, RouterBrand } from '../types/router';

export const ALL_ROUTER_BRANDS: RouterBrand[] = [
  'TP-Link',
  'Tenda',
  'Xiaomi',
  'Huawei',
  'ZTE',
  'D-Link',
  'ASUS',
  'Netgear',
  'MikroTik',
  'TOTOLINK',
  'Mercusys',
  'Nokia',
  'FiberHome',
  'Ubiquiti',
  'OpenWrt',
  'Other',
];

export const FALLBACK_BRAND_CATALOG: BrandSupportProfile[] = ALL_ROUTER_BRANDS.map((brand) => ({
  brand,
  popularModels: [
    brand === 'OpenWrt' ? 'NanoPi R4S' : brand === 'MikroTik' ? 'RB5009' : `${brand} Gateway`,
  ],
  defaultIp:
    brand === 'ASUS'
      ? '192.168.50.1'
      : brand === 'MikroTik'
        ? '192.168.88.1'
        : brand === 'Xiaomi'
          ? '192.168.31.1'
          : brand === 'Huawei'
            ? '192.168.3.1'
            : brand === 'Nokia'
              ? '192.168.1.254'
              : '192.168.1.1',
  defaultPort: brand === 'MikroTik' || brand === 'Ubiquiti' || brand === 'Nokia' ? 443 : 80,
  recommendedMethod:
    brand === 'OpenWrt'
      ? 'openwrt_ubus'
      : brand === 'MikroTik'
        ? 'mikrotik_rest'
        : brand === 'Ubiquiti'
          ? 'vendor_api'
          : 'local_http',
  protocolSummary: 'Standard vendor management interface',
  capabilities: {
    supportsCpuRam: brand === 'OpenWrt' || brand === 'MikroTik' || brand === 'ASUS' || brand === 'Ubiquiti',
    supportsDeviceBlock: brand !== 'Other',
    supportsDeviceRename: brand !== 'ZTE' && brand !== 'Nokia' && brand !== 'FiberHome' && brand !== 'Other',
    supportsBandwidthLimit: brand === 'OpenWrt' || brand === 'MikroTik' || brand === 'ASUS' || brand === 'Ubiquiti',
    supportsQos: brand !== 'ZTE' && brand !== 'Nokia' && brand !== 'FiberHome' && brand !== 'Other',
    supportsGuestWifi: brand !== 'Other',
    supportsWpa3: brand !== 'ZTE' && brand !== 'Tenda' && brand !== 'FiberHome' && brand !== 'Other',
    supportsChannelConfig: brand !== 'Other',
    supportsHideSsid: brand !== 'Other',
    supportsFirewallView: brand !== 'Other',
    supportsReboot: brand !== 'Other',
    supportsPerDeviceTraffic: brand === 'OpenWrt' || brand === 'MikroTik' || brand === 'ASUS' || brand === 'Ubiquiti',
    supportsAdminPasswordChange: brand !== 'OpenWrt' && brand !== 'MikroTik' && brand !== 'Other',
    supportedProtocols: ['local_http', 'local_https', 'ssh', 'snmp'],
    integrationNote: 'Verify adapter capability matrix with live connection test.',
  },
}));
