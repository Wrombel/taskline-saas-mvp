## ADR 007: Redis as a Best-Effort Cache with Tiered Consistency for Authorization Data

### Status

Accepted. Amends ADR 004: immediate effect of permission changes is guaranteed for sensitive writes, while reads observe bounded staleness.

### Context

Every tenant-scoped request needs the tenant (status) and the user's membership (state, role), in addition to the authenticated session. MongoDB is the source of truth for all of it. ADR 004 already accepts a fast server-side store for sessions, and Redis is part of the stack.

The initial implementation applied inconsistent rules:

- Registration, login, and tenant creation treated a failed cache write as non-fatal, because MongoDB is authoritative and the cache is rebuilt on the next miss.
- Request authentication returned an error on any Redis failure, and queried MongoDB for user state on every request even on a session cache hit, so the cache saved only a single lookup.

The authorization specification (`authZ-permission.md`, "Suspended Membership Lockdown") requires permissions to be revoked immediately. Enforcing that on every request means reading MongoDB on every request, which leaves little purpose for a cache. The model therefore needs an explicit, documented trade-off between freshness and load.

We evaluated the following alternatives:

- **Always Strict (no authorization cache):** The simplest option with the strongest guarantee, at the cost of a MongoDB round trip on every request.
- **Fully Cache-Based, Including Writes:** The fastest option, but a suspended or removed member could keep writing until the TTL expires, or indefinitely if an invalidation is lost. This violates the specification for sensitive operations.
- **Tiered Consistency:** A cache-backed fast path where staleness is acceptable, and a strict path where it is not.

### Decision

MongoDB remains the single source of truth, and Redis is a cache that is never authoritative. We adopted two consistency tiers:

- **Loose Tier (bounded staleness):** Reads, and writes explicitly classified as loose, authorize against Redis without querying MongoDB on a cache hit. Staleness is bounded by the entry TTL (5 minutes) and cut short by explicit invalidation.
- **Strict Tier:** Sensitive writes bypass the cache. They verify tenant status, membership state and role, and the session's user version against MongoDB, preferably as part of the write's own filter or transaction so that no extra round trip is needed. **Strict is the default**, and a handler is loose only by explicit opt-in. The initial strict set is membership and role changes, suspension and removal, ownership transfer, invitations, tenant archive and restore, and any write to a suspended or archived context. The classification of the remaining write operations (e.g., task content changes) is decided per command in the domain specification, based on measured usage.

Cache layout:

- **Keys:** `tenant:by-slug:{slug}` (tenant id, status, name) and `membership:{userId}:{slug}` (membership id, role, state, team accesses). Both keys are derived from the request itself, so they are fetched together with a single `MGET`.
- **Separated Mutability:** The slug-to-tenant mapping never changes (ADR 006). Tenant-level state (e.g., archived) and per-user membership live in separate keys, so archiving a tenant needs one `DEL` instead of one per member.
- **Versioning:** Membership documents carry a monotonic `version` incremented on every change, and cache entries store it. Cache population is version-guarded (e.g., via a Lua script): an entry is written only if no newer version is present, which prevents a concurrent reader from re-inserting a pre-change value after an invalidation.

Write path and failure policy:

- **Mongo First:** A mutation commits in MongoDB, and then deletes the affected cache keys.
- **Invalidation Is Mandatory:** If the `DEL` fails, the command returns a 5xx and the client retries. Commands are idempotent, so a retry is safe. The TTL is a safety net that bounds the damage, not a replacement for invalidation.
- **Population Is Best-Effort:** A failed cache write after a miss is logged and ignored.
- **Graceful Degradation:** A miss or a Redis outage on the read path falls back to MongoDB instead of failing the request.
- **No Negative Caching:** "Tenant not found" and "not a member" results are not cached (or are cached for a few seconds at most). This prevents unbounded key growth from arbitrary slugs and keeps new tenants and memberships visible immediately.

Session and user version handling is described in ADR 008.

### Consequences

- **Positive:**
  - **Reduced Database Load:** A tenant-scoped read costs a single `MGET` on a hit, so MongoDB load no longer scales with read traffic.
  - **Immediate Effect Where It Matters:** Sensitive operations never depend on cache freshness or on a successfully delivered invalidation.
  - **Availability:** A Redis outage degrades latency, not availability, and the failure policy is now the same in every flow.
  - **Safe by Default:** Because strict is the default, forgetting to classify an operation errs on the side of correctness.
- **Negative:**
  - **Staleness Window on Reads:** A suspended or removed member may keep reading for up to 5 minutes, or until invalidation succeeds. This weakens the "immediate lockdown" from the specification for reads and must be documented and accepted explicitly.
  - **Dual-Write Discipline:** Every mutation of tenant or membership data must invalidate its keys. A forgotten `DEL` silently extends the staleness window to the TTL, so invalidation must be centralized and covered by tests, including a concurrent read-during-write scenario.
  - **Errors After Successful Commits:** A failed invalidation surfaces as an error even though the change is committed, which relies on idempotent retries on the client.
  - **Two Code Paths:** The loose and strict paths double the testing surface, and an operation misclassified as loose is a security defect.
  - **Cache Ahead of Measurement:** The cache is introduced by design rather than by a measured bottleneck, because indexed MongoDB lookups may already be fast enough. Hit ratio and latency should be measured, and the cache removed from paths where it does not pay off.
  - **Specification Updates Required:** `authZ-permission.md` ("Suspended Membership Lockdown") must state the two guarantees: immediate for strict operations, bounded by the TTL for reads.
