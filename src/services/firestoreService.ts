import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { SavedRouterProfile } from '../types/router';

export type AppUserRole = 'admin' | 'operator' | 'viewer';
export type AppUserStatus = 'active' | 'suspended';

export interface UserProfileRecord {
  uid: string;
  displayName: string;
  role: AppUserRole;
  status: AppUserStatus;
  routerCount: number;
  email?: string;
}

export interface LoginHistoryItem {
  id: string;
  uid: string;
  displayName: string;
  provider: string;
  userAgent: string;
  status: 'success' | 'failed';
  timestamp: string;
}

export interface ActivityLogItem {
  id: string;
  uid: string;
  actorName: string;
  action: string;
  target: string;
  category: 'auth' | 'router' | 'wifi' | 'device' | 'security' | 'admin' | 'diagnostics';
  severity: 'info' | 'warning' | 'critical';
  timestamp: string;
}

export interface DiagnosticItem {
  id: string;
  uid: string;
  routerBrand: string;
  targetHost: string;
  protocol: string;
  status: 'reachable' | 'unreachable' | 'auth_failed' | 'unsupported';
  latencyMs: number;
  summary: string;
  createdAt: string;
}

export interface AppSettingsRecord {
  id: string;
  sessionTimeoutMinutes: number;
  enforceHttpsRouters: boolean;
  maxRoutersPerUser: number;
  auditRetentionDays: number;
  updatedBy: string;
}

const BOOTSTRAP_ADMIN_EMAIL = 'mde775917@gmail.com';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `id_${Date.now()}`;
}

function formatTs(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

export async function ensureUserProfile(user: User): Promise<UserProfileRecord> {
  const uid = sanitizeId(user.uid);
  const userRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private', 'info');
  const displayName = (user.displayName || user.email?.split('@')[0] || 'Network Operator').slice(0, 80);
  const email = (user.email || 'unknown@local').slice(0, 160);
  const isBootstrap = Boolean(user.emailVerified && user.email === BOOTSTRAP_ADMIN_EMAIL);

  let existingSnap;
  try {
    existingSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }

  let profile: UserProfileRecord;

  if (!existingSnap.exists()) {
    const initialRole: AppUserRole = isBootstrap ? 'admin' : 'viewer';
    try {
      await setDoc(userRef, {
        uid,
        displayName,
        role: initialRole,
        status: 'active',
        routerCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${uid}`);
    }

    try {
      await setDoc(privateRef, {
        uid,
        email,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${uid}/private/info`);
    }

    profile = { uid, displayName, role: initialRole, status: 'active', routerCount: 0, email };
  } else {
    const data = existingSnap.data();
    profile = {
      uid,
      displayName: String(data.displayName ?? displayName),
      role: (data.role as AppUserRole) ?? 'viewer',
      status: (data.status as AppUserStatus) ?? 'active',
      routerCount: Number(data.routerCount ?? 0),
      email,
    };
    try {
      await setDoc(
        privateRef,
        { uid, email, updatedAt: serverTimestamp() },
        { merge: true },
      );
    } catch {
      // Non-blocking private email refresh.
    }
  }

  // Record login history entry
  try {
    await addDoc(collection(db, 'loginHistory'), {
      uid,
      displayName,
      provider: user.providerData[0]?.providerId || 'google.com',
      userAgent: (typeof navigator !== 'undefined' ? navigator.userAgent : 'Web Client').slice(0, 160),
      status: 'success',
      timestamp: serverTimestamp(),
    });
  } catch {
    // Non-blocking audit write
  }

  return profile;
}

export async function fetchUserRouters(uid: string): Promise<SavedRouterProfile[]> {
  const path = 'routers';
  try {
    const q = query(
      collection(db, path),
      where('ownerUid', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerUid: String(data.ownerUid),
        customName: String(data.customName),
        brand: data.brand,
        model: String(data.model),
        ipAddress: String(data.ipAddress),
        port: Number(data.port),
        connectionMethod: data.connectionMethod,
        username: String(data.username),
        status: data.status,
        firmwareVersion: String(data.firmwareVersion ?? ''),
        supportedFeatures: Array.isArray(data.supportedFeatures) ? data.supportedFeatures : [],
        createdAt: formatTs(data.createdAt),
        updatedAt: formatTs(data.updatedAt),
      } as SavedRouterProfile;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveRouterProfile(
  uid: string,
  profile: Omit<SavedRouterProfile, 'ownerUid' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const routerId = sanitizeId(profile.id);
  const path = `routers/${routerId}`;
  const ref = doc(db, 'routers', routerId);

  let existingSnap;
  try {
    existingSnap = await getDoc(ref);
  } catch {
    existingSnap = null;
  }

  const sanitizedFeatures = profile.supportedFeatures.slice(0, 16).map((f) => String(f).slice(0, 40));

  try {
    if (!existingSnap || !existingSnap.exists()) {
      await setDoc(ref, {
        id: routerId,
        ownerUid: uid,
        customName: profile.customName.slice(0, 64),
        brand: profile.brand,
        model: profile.model.slice(0, 80),
        ipAddress: profile.ipAddress.slice(0, 128),
        port: Number(profile.port),
        connectionMethod: profile.connectionMethod,
        username: profile.username.slice(0, 64),
        status: profile.status,
        firmwareVersion: profile.firmwareVersion.slice(0, 64),
        supportedFeatures: sanitizedFeatures,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        customName: profile.customName.slice(0, 64),
        model: profile.model.slice(0, 80),
        ipAddress: profile.ipAddress.slice(0, 128),
        port: Number(profile.port),
        connectionMethod: profile.connectionMethod,
        username: profile.username.slice(0, 64),
        status: profile.status,
        firmwareVersion: profile.firmwareVersion.slice(0, 64),
        supportedFeatures: sanitizedFeatures,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteRouterProfile(routerId: string): Promise<void> {
  const safeId = sanitizeId(routerId);
  const path = `routers/${safeId}`;
  try {
    await deleteDoc(doc(db, 'routers', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function logActivity(
  uid: string,
  actorName: string,
  action: string,
  target: string,
  category: ActivityLogItem['category'],
  severity: ActivityLogItem['severity'] = 'info',
): Promise<void> {
  const path = 'activityLogs';
  try {
    await addDoc(collection(db, path), {
      uid,
      actorName: actorName.slice(0, 80),
      action: action.slice(0, 100),
      target: target.slice(0, 100),
      category,
      severity,
      timestamp: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function logDiagnostic(
  uid: string,
  diag: Omit<DiagnosticItem, 'id' | 'uid' | 'createdAt'>,
): Promise<void> {
  const path = 'diagnostics';
  try {
    await addDoc(collection(db, path), {
      uid,
      routerBrand: diag.routerBrand.slice(0, 40),
      targetHost: diag.targetHost.slice(0, 128),
      protocol: diag.protocol.slice(0, 40),
      status: diag.status,
      latencyMs: Math.max(0, Math.min(60000, Math.round(diag.latencyMs))),
      summary: diag.summary.slice(0, 240),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchAdminDashboardData(uid: string, isAdmin: boolean): Promise<{
  users: UserProfileRecord[];
  loginHistory: LoginHistoryItem[];
  activityLogs: ActivityLogItem[];
  diagnostics: DiagnosticItem[];
  settings: AppSettingsRecord;
}> {
  let users: UserProfileRecord[] = [];
  if (isAdmin) {
    try {
      const snap = await getDocs(query(collection(db, 'users'), limit(50)));
      users = snap.docs.map((d) => {
        const data = d.data();
        return {
          uid: d.id,
          displayName: String(data.displayName ?? 'User'),
          role: (data.role as AppUserRole) ?? 'viewer',
          status: (data.status as AppUserStatus) ?? 'active',
          routerCount: Number(data.routerCount ?? 0),
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'users');
    }
  }

  let loginHistory: LoginHistoryItem[] = [];
  try {
    const q = isAdmin
      ? query(collection(db, 'loginHistory'), orderBy('timestamp', 'desc'), limit(25))
      : query(collection(db, 'loginHistory'), where('uid', '==', uid), orderBy('timestamp', 'desc'), limit(25));
    const snap = await getDocs(q);
    loginHistory = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        uid: String(data.uid),
        displayName: String(data.displayName),
        provider: String(data.provider),
        userAgent: String(data.userAgent),
        status: data.status === 'failed' ? 'failed' : 'success',
        timestamp: formatTs(data.timestamp),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'loginHistory');
  }

  let activityLogs: ActivityLogItem[] = [];
  try {
    const q = isAdmin
      ? query(collection(db, 'activityLogs'), orderBy('timestamp', 'desc'), limit(35))
      : query(collection(db, 'activityLogs'), where('uid', '==', uid), orderBy('timestamp', 'desc'), limit(35));
    const snap = await getDocs(q);
    activityLogs = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        uid: String(data.uid),
        actorName: String(data.actorName),
        action: String(data.action),
        target: String(data.target),
        category: data.category,
        severity: data.severity,
        timestamp: formatTs(data.timestamp),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'activityLogs');
  }

  let diagnostics: DiagnosticItem[] = [];
  try {
    const q = isAdmin
      ? query(collection(db, 'diagnostics'), orderBy('createdAt', 'desc'), limit(25))
      : query(collection(db, 'diagnostics'), where('uid', '==', uid), orderBy('createdAt', 'desc'), limit(25));
    const snap = await getDocs(q);
    diagnostics = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        uid: String(data.uid),
        routerBrand: String(data.routerBrand),
        targetHost: String(data.targetHost),
        protocol: String(data.protocol),
        status: data.status,
        latencyMs: Number(data.latencyMs),
        summary: String(data.summary),
        createdAt: formatTs(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'diagnostics');
  }

  let settings: AppSettingsRecord = {
    id: 'global',
    sessionTimeoutMinutes: 30,
    enforceHttpsRouters: false,
    maxRoutersPerUser: 15,
    auditRetentionDays: 90,
    updatedBy: 'System Default',
  };

  try {
    const settingsSnap = await getDoc(doc(db, 'appSettings', 'global'));
    if (settingsSnap.exists()) {
      const data = settingsSnap.data();
      settings = {
        id: 'global',
        sessionTimeoutMinutes: Number(data.sessionTimeoutMinutes ?? 30),
        enforceHttpsRouters: Boolean(data.enforceHttpsRouters ?? false),
        maxRoutersPerUser: Number(data.maxRoutersPerUser ?? 15),
        auditRetentionDays: Number(data.auditRetentionDays ?? 90),
        updatedBy: String(data.updatedBy ?? 'Admin'),
      };
    }
  } catch {
    // Use default config if appSettings/global hasn't been initialized yet.
  }

  return { users, loginHistory, activityLogs, diagnostics, settings };
}

export async function updateUserRoleAndStatus(
  targetUid: string,
  role: AppUserRole,
  status: AppUserStatus,
  adminUid: string,
): Promise<void> {
  const safeUid = sanitizeId(targetUid);
  const path = `users/${safeUid}`;
  try {
    await updateDoc(doc(db, 'users', safeUid), {
      role,
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  const adminDoc = doc(db, 'admins', safeUid);
  try {
    if (role === 'admin') {
      await setDoc(adminDoc, {
        uid: safeUid,
        grantedBy: adminUid,
        createdAt: serverTimestamp(),
      });
    } else if (safeUid !== adminUid) {
      await deleteDoc(adminDoc);
    }
  } catch {
    // Ignore if admin grant wasn't present on demote.
  }
}

export async function saveAppSettings(
  adminUid: string,
  settings: Omit<AppSettingsRecord, 'id' | 'updatedBy'>,
): Promise<void> {
  const path = 'appSettings/global';
  try {
    await setDoc(doc(db, 'appSettings', 'global'), {
      id: 'global',
      sessionTimeoutMinutes: Math.max(5, Math.min(1440, settings.sessionTimeoutMinutes)),
      enforceHttpsRouters: Boolean(settings.enforceHttpsRouters),
      maxRoutersPerUser: Math.max(1, Math.min(100, settings.maxRoutersPerUser)),
      auditRetentionDays: Math.max(7, Math.min(365, settings.auditRetentionDays)),
      updatedBy: adminUid.slice(0, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
