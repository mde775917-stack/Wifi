import crypto from 'node:crypto';
import type { RouterCredentials } from '../src/types/router.ts';

interface EncryptedPayload {
  iv: string;
  tag: string;
  ciphertext: string;
}

export interface RouterSessionRecord {
  sessionId: string;
  ownerUid: string;
  routerId: string;
  encryptedCredentials: EncryptedPayload;
  adapterState: {
    ubusSid?: string;
    connectedAt: number;
    lastAccessedAt: number;
    firmwareVersion?: string;
  };
}

// Runtime AES-256-GCM key: reads ROUTER_VAULT_SECRET if provided, otherwise ephemeral 256-bit key in memory.
const RAW_SECRET = process.env.ROUTER_VAULT_SECRET;
const VAULT_KEY: Buffer =
  RAW_SECRET && RAW_SECRET.length >= 32
    ? crypto.createHash('sha256').update(RAW_SECRET).digest()
    : crypto.randomBytes(32);

const SESSION_TTL_MS = 30 * 60 * 1000;
const sessions = new Map<string, RouterSessionRecord>();

function encryptJson(value: unknown): EncryptedPayload {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', VAULT_KEY, iv);
  const plaintext = Buffer.from(JSON.stringify(value), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ciphertext: encrypted.toString('base64'),
  };
}

function decryptJson<T>(payload: EncryptedPayload): T {
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    VAULT_KEY,
    Buffer.from(payload.iv, 'base64'),
  );
  decipher.setAuthTag(Buffer.from(payload.tag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(payload.ciphertext, 'base64')),
    decipher.final(),
  ]);
  return JSON.parse(decrypted.toString('utf8')) as T;
}

export function createEncryptedSession(
  ownerUid: string,
  routerId: string,
  credentials: RouterCredentials,
  ubusSid?: string,
  firmwareVersion?: string,
): RouterSessionRecord {
  purgeExpiredSessions();
  const sessionId = crypto.randomUUID();
  const now = Date.now();
  const record: RouterSessionRecord = {
    sessionId,
    ownerUid,
    routerId,
    encryptedCredentials: encryptJson(credentials),
    adapterState: {
      ubusSid,
      connectedAt: now,
      lastAccessedAt: now,
      firmwareVersion,
    },
  };
  sessions.set(sessionId, record);
  return record;
}

export function getOwnedSession(
  sessionId: string,
  ownerUid: string,
): { record: RouterSessionRecord; credentials: RouterCredentials } | null {
  purgeExpiredSessions();
  const record = sessions.get(sessionId);
  if (!record) return null;
  if (record.ownerUid !== ownerUid) {
    // Strict owner isolation: even admins cannot read another user's router session.
    return null;
  }
  record.adapterState.lastAccessedAt = Date.now();
  const credentials = decryptJson<RouterCredentials>(record.encryptedCredentials);
  return { record, credentials };
}

export function updateSessionPassword(
  sessionId: string,
  ownerUid: string,
  newPassword: string,
): boolean {
  const found = getOwnedSession(sessionId, ownerUid);
  if (!found) return false;
  found.credentials.password = newPassword;
  found.record.encryptedCredentials = encryptJson(found.credentials);
  return true;
}

export function destroyOwnedSession(sessionId: string, ownerUid: string): boolean {
  const record = sessions.get(sessionId);
  if (!record || record.ownerUid !== ownerUid) return false;
  sessions.delete(sessionId);
  return true;
}

export function listOwnedSessionSummaries(ownerUid: string) {
  purgeExpiredSessions();
  const list: Array<{
    sessionId: string;
    routerId: string;
    connectedAt: number;
    lastAccessedAt: number;
    firmwareVersion?: string;
  }> = [];
  for (const record of sessions.values()) {
    if (record.ownerUid === ownerUid) {
      list.push({
        sessionId: record.sessionId,
        routerId: record.routerId,
        connectedAt: record.adapterState.connectedAt,
        lastAccessedAt: record.adapterState.lastAccessedAt,
        firmwareVersion: record.adapterState.firmwareVersion,
      });
    }
  }
  return list;
}

function purgeExpiredSessions(): void {
  const cutoff = Date.now() - SESSION_TTL_MS;
  for (const [id, record] of sessions.entries()) {
    if (record.adapterState.lastAccessedAt < cutoff) {
      sessions.delete(id);
    }
  }
}
