# Security Specification — WiFi Control Pro Firestore Rules

## 1. Data Invariants
1. **Zero Router Secrets in Firestore**: Router admin passwords, session cookies, and SSH/SNMP secrets are never stored in Firestore. Only non-secret `RouterProfile` metadata is persisted.
2. **Strict Router Isolation (No Admin Override)**: A `RouterProfile` in `/routers/{routerId}` is strictly owned by `ownerUid == request.auth.uid`. Application administrators (`isAdmin()`) have **zero** read, list, update, or delete privileges on `/routers/{routerId}`.
3. **PII Split Collection**: User emails are isolated in `/users/{userId}/private/info` and readable only by the owner or verified admin.
4. **Role Escalation Prevention**: Users cannot assign themselves `'admin'` or `'operator'` roles on registration unless they match the verified bootstrap admin email (`mde775917@gmail.com`), and users cannot mutate their own `role` or `status` fields on update.
5. **Immutable Audit Trails**: `loginHistory`, `activityLogs`, and `diagnostics` are append-only (`update` and `delete` denied) with server-validated `request.time` timestamps.
6. **Zero Shadow Fields & Bounded Strings/Arrays**: Every collection validates exact keys via `hasAll` + `hasOnly`, enforces `.size()` limits on every string and array, and checks `isValidId()` on document IDs.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Admin Snooping on User Router**: Verified admin tries `get /routers/userB_router` -> `PERMISSION_DENIED`.
2. **Self-Assigned Admin Role on Signup**: Unprivileged user creates `/users/{uid}` with `role: "admin"` -> `PERMISSION_DENIED`.
3. **Role Escalation on Profile Update**: User updates `/users/{uid}` with `affectedKeys: ['role']` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection on Router Create**: Owner creates `/routers/{id}` with extra field `isBypassed: true` -> `PERMISSION_DENIED`.
5. **Password Leak Field on Router Update**: Owner updates `/routers/{id}` trying to add `adminPassword: "secret"` -> `PERMISSION_DENIED`.
6. **ID Poisoning**: User creates `/routers/{2KB_string}` -> `PERMISSION_DENIED` by `isValidId()`.
7. **Unverified Email Spoofing**: Token with `email: "mde775917@gmail.com"` and `email_verified: false` attempts admin write -> `PERMISSION_DENIED`.
8. **Blanket List Query Scraping**: User lists `/routers` without `where('ownerUid', '==', uid)` -> `PERMISSION_DENIED` (`resource.data.ownerUid == request.auth.uid`).
9. **PII Leakage**: User A attempts `get /users/userB/private/info` -> `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: User creates `/activityLogs/{id}` with forged past `timestamp` instead of `request.time` -> `PERMISSION_DENIED`.
11. **Audit Log Tampering**: User or admin attempts `delete` or `update` on `/loginHistory/{id}` -> `PERMISSION_DENIED`.
12. **Unbounded Array Resource Exhaustion**: Owner creates `/routers/{id}` with 25 entries in `supportedFeatures` (max 16) -> `PERMISSION_DENIED`.
