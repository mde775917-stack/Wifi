import net from 'node:net';

export interface TargetValidationResult {
  valid: boolean;
  reason?: string;
  normalizedHost?: string;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
  'instance-data',
]);

function isBlockedIpv4(ip: string): string | null {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return 'Invalid IPv4 address format.';
  }
  const [a, b] = parts;
  if (a === 127) return 'Loopback addresses (127.0.0.0/8) are blocked for security.';
  if (a === 0) return 'Unspecified addresses (0.0.0.0/8) are blocked.';
  if (a === 169 && b === 254) return 'Link-local metadata addresses (169.254.0.0/16) are blocked.';
  if (a >= 224) return 'Multicast or reserved IPv4 addresses are blocked.';
  return null;
}

function isBlockedIpv6(ip: string): string | null {
  const lower = ip.toLowerCase();
  if (lower === '::1' || lower === '::' || lower.startsWith('fe80:') || lower.startsWith('ff')) {
    return 'Loopback, link-local, or multicast IPv6 targets are blocked.';
  }
  if (lower.startsWith('::ffff:')) {
    const mapped = lower.slice(7);
    if (net.isIPv4(mapped)) {
      return isBlockedIpv4(mapped);
    }
  }
  return null;
}

export function validateRouterTarget(host: string, port: number): TargetValidationResult {
  if (!host || typeof host !== 'string') {
    return { valid: false, reason: 'Router IP address or hostname is required.' };
  }
  const trimmed = host.trim();
  if (trimmed.length < 3 || trimmed.length > 128) {
    return { valid: false, reason: 'Router address length must be between 3 and 128 characters.' };
  }
  if (/^https?:\/\//i.test(trimmed) || /[\/\s?#]/.test(trimmed)) {
    return {
      valid: false,
      reason: 'Enter only the router IP or hostname (without http://, paths, or query parameters).',
    };
  }

  const lower = trimmed.toLowerCase();
  if (BLOCKED_HOSTNAMES.has(lower)) {
    return { valid: false, reason: 'Loopback and cloud metadata hostnames are blocked.' };
  }

  const ipVersion = net.isIP(trimmed);
  if (ipVersion === 4) {
    const err = isBlockedIpv4(trimmed);
    if (err) return { valid: false, reason: err };
  } else if (ipVersion === 6) {
    const err = isBlockedIpv6(trimmed);
    if (err) return { valid: false, reason: err };
  } else if (!/^[a-zA-Z0-9.-]+$/.test(trimmed)) {
    return { valid: false, reason: 'Hostname contains invalid characters.' };
  }

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return { valid: false, reason: 'Port must be an integer between 1 and 65535.' };
  }

  return { valid: true, normalizedHost: trimmed };
}
