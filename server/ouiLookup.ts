const OUI_PREFIXES: Record<string, string> = {
  '00:1A:11': 'Google LLC',
  '3C:5A:B4': 'Google LLC',
  'F4:F5:D8': 'Google LLC',
  '00:17:F2': 'Apple, Inc.',
  '3C:22:FB': 'Apple, Inc.',
  'A4:83:E7': 'Apple, Inc.',
  'D0:81:7A': 'Apple, Inc.',
  'F0:18:98': 'Apple, Inc.',
  '28:6A:BA': 'Apple, Inc.',
  'B8:27:EB': 'Raspberry Pi Foundation',
  'DC:A6:32': 'Raspberry Pi Trading',
  'E4:5F:01': 'Raspberry Pi Trading',
  '18:FE:34': 'Espressif Inc.',
  '24:6F:28': 'Espressif Inc.',
  '30:AE:A4': 'Espressif Inc.',
  '7C:9E:BD': 'Espressif Inc.',
  '00:1B:63': 'Intel Corporate',
  '3C:F8:62': 'Intel Corporate',
  '8C:8D:28': 'Intel Corporate',
  'A4:C3:F0': 'Intel Corporate',
  '24:4B:FE': 'ASUSTek Computer',
  'AC:9E:17': 'ASUSTek Computer',
  '50:C7:BF': 'TP-Link Systems',
  '98:DA:C4': 'TP-Link Systems',
  'B0:95:75': 'TP-Link Systems',
  '00:0C:29': 'VMware, Inc.',
  '08:00:27': 'Oracle VirtualBox',
  '64:16:66': 'Nest Labs',
  '38:F9:D3': 'Apple, Inc.',
  '84:38:35': 'Apple, Inc.',
  '94:9A:A9': 'Samsung Electronics',
  'CC:07:AB': 'Samsung Electronics',
  'FC:A1:3E': 'Samsung Electronics',
  '00:04:4B': 'NVIDIA Corporation',
  '48:B0:2D': 'NVIDIA Corporation',
  '78:2B:CB': 'Dell Inc.',
  'D4:BE:D9': 'Dell Inc.',
  '00:D9:D1': 'Sony Interactive Entertainment',
  '70:9E:29': 'Sony Interactive Entertainment',
  '74:AC:B9': 'Ubiquiti Inc.',
  'F0:9F:C2': 'Ubiquiti Inc.',
  '64:6E:97': 'Xiaomi Communications',
  '78:11:DC': 'Xiaomi Communications',
  '00:E0:FC': 'Huawei Technologies',
  '48:DB:50': 'Huawei Technologies',
  'C4:71:54': 'MikroTik',
  'D4:CA:6D': 'MikroTik',
};

export function lookupManufacturer(mac: string): string {
  const normalized = mac.trim().toUpperCase().replace(/-/g, ':');
  const prefix = normalized.slice(0, 8);
  if (OUI_PREFIXES[prefix]) {
    return OUI_PREFIXES[prefix];
  }
  const secondChar = normalized.charAt(1);
  if (['2', '6', 'A', 'E'].includes(secondChar)) {
    return 'Randomized / Private MAC';
  }
  return 'Unidentified Vendor';
}
