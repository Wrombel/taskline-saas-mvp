## ADR 008: Session Lifecycle, Invalidation, and Cookie Policy

### Status

Accepted. Amends ADR 004: the session content, the `SameSite` cookie attribute, and the guarantee of instant effect.

### Context

ADR 004 established opaque, server-side sessions. Moving the tenant context out of the session (ADR 006) and introducing tiered consistency (ADR 007) required decisions that ADR 004 either does not cover or contradicts:

- **Session Content:** What a session holds once it no longer carries a tenant.
- **Operation Ordering:** In which order MongoDB and Redis are updated, and what happens when a step fails.
- **Global Invalidation:** How all sessions of a user are ended (e.g., on deactivation) without enumerating cached entries.
- **Cookie Attributes:** ADR 004 specifies `SameSite=Strict`, while the implementation uses `Lax`.
- **Revocation Model:** The specification models a soft `Revoked` state, while the implementation deletes the session document.

### Decision

- **Identity-Only Session:** A session identifies a user on a device. It contains no tenant, membership, role, or permission data, which are resolved per request (ADR 006, ADR 007). Switching tenants never mutates a session.
- **Token Handling (unchanged from ADR 004):** The token is opaque and random. Only its hash is stored in MongoDB and used as the Redis key, while the raw value exists only in the cookie. One active token exists per device.
- **Cookie Policy:** `HttpOnly`, signed, `Secure` in production, and `SameSite=Lax` instead of `Strict`. `Strict` withholds the cookie on top-level navigations from external origins (invitation e-mails, notification links), so tenant deep links would appear logged out. `Lax` still withholds it on cross-site POST, PUT, and DELETE requests, which covers CSRF for state-changing requests on the condition that **no GET endpoint has side effects**.
- **Lifetime:** Sliding expiration bounded by an absolute maximum lifetime. The slide is an atomic conditional update in MongoDB.
- **Creation Order:** The session is persisted in MongoDB first, and then cached in Redis on a best-effort basis. A failed cache write is logged and does not fail the request.
- **Cache TTL:** Cached session entries use a short TTL (5 minutes) instead of the session's full lifetime, so a lost invalidation self-heals quickly.
- **Revocation:** Logout deletes the session document and then the cache entry. Revoked sessions are not retained as a soft `Revoked` state. Logging out an already missing session is treated as a success, in line with the soft-error rule in `errors.md`.
- **Global Invalidation:** Events that must end all sessions of a user (e.g., account deactivation) increment `User.sessionVersion` and delete the user's session documents. Each session records the version it was created under, and a mismatch makes it invalid. Strict operations compare the version against MongoDB. Loose reads compare it against the user version cached in Redis (5-minute TTL), which is refreshed or deleted right after the MongoDB update. This avoids enumerating the cache keys of a user's sessions.
- **Failure Policy:** As defined in ADR 007. A Redis miss or outage during authentication falls back to MongoDB, replacing the previous behavior of failing the request. A failed invalidation fails the command and is retried.

### Consequences

- **Positive:**
  - **Global Kill Switch:** A version increment invalidates every session of a user without enumerating them, including entries that are cached.
  - **Stable Session Cache:** Because sessions change only on authentication events, cached entries are rarely invalidated and the cache stays simple.
  - **Working Deep Links:** `Lax` keeps users signed in when they arrive from e-mails and notifications.
  - **Resilient Authentication:** A Redis outage no longer makes authenticated endpoints unavailable.
  - **Simpler Lifecycle:** Without a soft `Revoked` state, there are no terminal session states to model or filter.
- **Negative:**
  - **Weaker Than Strict:** `Lax` sends the cookie on cross-site top-level GET navigations. Safety depends on the rule that GET requests have no side effects. If that ever stops being true, additional CSRF defenses (e.g., an `Origin` header check or a token) are required.
  - **Stale Reads After Deactivation:** Existing sessions of a deactivated user may still pass loose reads for up to 5 minutes, until the cached version is refreshed. Strict operations reject them immediately.
  - **No Revocation History:** Hard deletion loses the record of revoked sessions. If an audit trail is required, it must be recorded separately in audit logging.
  - **Additional Cache Key Family:** The cached user version must be kept in sync with `User.sessionVersion` and is subject to the same mandatory invalidation rule as in ADR 007.
  - **Specification Updates Required:** `01-identity-context.md` (session states, `Revoked` as a soft delete), `system-processes.md` (session revocation and downgrade of `TenantBound` sessions), and ADR 004 (`SameSite=Strict`, session-stored context) must be updated.
