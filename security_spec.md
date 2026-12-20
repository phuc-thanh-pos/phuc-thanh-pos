# Security Specification — Phúc Thanh POS

## 1. Data Invariants
1. Every document inside `/workspaces/{workspaceId}/...` belongs to a valid workspace whose `ownerUid` matches the verified Firebase Auth owner or the bootstrapped admin email (`khoangiengcongnghieptayninh@gmail.com`) with `email_verified == true`.
2. Unauthenticated users (`request.auth == null`) and unverified accounts (`request.auth.token.email_verified != true`) are denied all reads and writes.
3. All document IDs (`workspaceId`, `settingId`, `userId`, `categoryId`, `itemId`, `tableId`, `orderId`, `alertId`, `logId`, `shiftId`) must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
4. All strings enforce explicit `.size()` bounds to prevent resource exhaustion ("Denial of Wallet").
5. `Order.status` transitions are validated against `['open', 'paid', 'cancelled']` and `total >= 0`.
6. `StaffUser.role` is restricted to `['admin', 'cashier', 'waiter', 'kitchen']` and stores SHA-256 hashes (`passwordHash`, `pinHash`) rather than plain-text passwords.
7. `AuditLog` entries are append-only by workspace members (never mutated or deleted by non-admins).
8. Default-deny catch-all rule rejects all unmatched paths.

## 2. The "Dirty Dozen" Malicious Payloads
1. Unauthenticated read of `/workspaces/phuc_thanh_pos/orders/ord_1` -> `PERMISSION_DENIED`.
2. Unverified email spoof with `email == 'khoangiengcongnghieptayninh@gmail.com'` and `email_verified == false` -> `PERMISSION_DENIED`.
3. Cross-user access to a workspace owned by another UID -> `PERMISSION_DENIED`.
4. Invalid ID injection (`ord_$$$%%%`) -> `PERMISSION_DENIED`.
5. Oversized string (`name` > 120 chars) on `menuItems` -> `PERMISSION_DENIED`.
6. Negative price (`price: -5000`) on `menuItems` -> `PERMISSION_DENIED`.
7. Shadow field injection (`isAdmin: true`) on `orders` create -> `PERMISSION_DENIED`.
8. Invalid role escalation (`role: 'superroot'`) on `staffUsers` -> `PERMISSION_DENIED`.
9. Deleting an `auditLogs` entry as a non-admin -> `PERMISSION_DENIED`.
10. Invalid `status: 'hacked'` on `orders` update -> `PERMISSION_DENIED`.
11. Negative `total: -100` on `orders` -> `PERMISSION_DENIED`.
12. Creating an orphaned subcollection doc when `/workspaces/{workspaceId}` does not exist -> `PERMISSION_DENIED`.
