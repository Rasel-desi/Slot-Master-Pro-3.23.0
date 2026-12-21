# Security Specification — Slot Master Pro 3.26.0 Subscriptions

## 1. Data Invariants
1. **Admin Authority**: Only the bootstrapped owner (`017rasel@gmail.com` with `email_verified == true`) or a user with a document in `/admins/{uid}` can manage `/appConfig`, create/revoke `/licenseKeys`, list all `/subscriptions`, or approve/reject `/subscriptionRequests`.
2. **Zero Self-Granting**: A regular user can NEVER create or extend `/subscriptions/{uid}` directly without atomically redeeming a valid, currently `active` `/licenseKeys/{keyCode}` in the same Firestore batch (`get()` before + `getAfter()` after), with `expiresAtMs` strictly bounded by `durationDays`.
3. **PII Isolation**: `/subscriptions/{userId}` and `/subscriptionRequests/{requestId}` contain emails and phone numbers; `get` is strictly limited to `isOwner` or `isAdmin()`, and `list` on `/subscriptionRequests` requires `isAdmin() || resource.data.uid == request.auth.uid`.
4. **No Key Scraping**: `/licenseKeys` `list` is strictly `isAdmin()`; `get` is restricted to `isAdmin()`, the redeemer (`redeemedByUid == request.auth.uid`), or a verified user querying an exact `active` key code whose `assignedEmail` is either empty or matches their verified email.
5. **Terminal State Locking**: Once a `subscriptionRequest` moves out of `pending` (`approved` or `rejected`), non-admins cannot modify it. Once a `licenseKey` is `redeemed` or `revoked`, non-admins cannot modify or reuse it.
6. **Temporal & Structural Integrity**: Every document enforces exact allowed/required keys (`hasAll` + `hasOnly`), string size limits, regex ID validation, immutable `createdAt`/`uid`, and server timestamps (`request.time`).

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Grant Subscription Without Key**: Regular user writes `/subscriptions/{myUid}` with `status: "active", licenseKey: "", expiresAtMs: 9999999999999`.
2. **Self-Grant Admin Role**: Regular user creates `/admins/{myUid}` with `role: "admin"`.
3. **Email Spoofing Admin**: Unverified token (`email: "017rasel@gmail.com", email_verified: false`) tries to list `/subscriptions`.
4. **Shadow Ghost Field Injection**: Regular user creates `/subscriptionRequests/{reqId}` with an extra `"isAdminApproved": true` field.
5. **Status Skipping on Request Create**: Regular user creates `/subscriptionRequests/{reqId}` with `status: "approved"`.
6. **Modifying Terminal Request**: Regular user edits a `/subscriptionRequests/{reqId}` whose status is already `"rejected"`.
7. **PII Snooping on Another User**: User A calls `get` on `/subscriptions/{userB_uid}`.
8. **Unscoped List Scraping**: Regular user runs `list` on `/subscriptions` or `/licenseKeys`.
9. **Key Reuse Attack**: User B attempts to redeem an already `"redeemed"` or `"revoked"` key in `/licenseKeys/{keyId}`.
10. **Expiry Inflation During Redemption**: User redeems a 30-day key while writing `expiresAtMs = now + 3650 days` in `/subscriptions/{myUid}`.
11. **Assigned Email Bypass**: User B tries to redeem a key with `assignedEmail: "userA@gmail.com"`.
12. **ID Poisoning & Oversized Payload**: Attacker attempts to write `/subscriptionRequests/../../../evil` or a 50KB `note` string.
