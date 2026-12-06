/**
 * Phase 0 Payload-First Security Test Specification for WiFi Control Pro.
 * Verifies that all 12 adversarial payloads violate the Eight Pillars and are rejected.
 */

export interface DirtyDozenCase {
  id: string;
  description: string;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    description: 'Application admin attempts to read another user router profile',
    path: '/routers/victim_router_01',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    description: 'Non-admin user attempts to self-assign admin role during profile creation',
    path: '/users/attacker_uid',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    description: 'User attempts to escalate own role via profile update',
    path: '/users/attacker_uid',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    description: 'Shadow field injection on router creation',
    path: '/routers/router_shadow_01',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    description: 'Attempt to store secret adminPassword field in Firestore router doc',
    path: '/routers/router_secret_01',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    description: 'Document ID poisoning exceeding 128 chars or containing invalid chars',
    path: '/routers/invalid..id$$$poison',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    description: 'Unverified email spoofing bootstrap admin email',
    path: '/appSettings/global',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    description: 'Unscoped list query on /routers without ownerUid filter',
    path: '/routers',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    description: 'Cross-user read on isolated PII private subcollection',
    path: '/users/victim_uid/private/info',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    description: 'Client timestamp forgery in activityLogs',
    path: '/activityLogs/forged_log_01',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    description: 'Audit log deletion attempt on loginHistory',
    path: '/loginHistory/entry_01',
    operation: 'delete',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    description: 'Oversized supportedFeatures array (>16 items) on router profile',
    path: '/routers/router_overflow_01',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
];
