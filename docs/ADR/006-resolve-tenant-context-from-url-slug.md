## ADR 006: Resolving Tenant Context from the URL Slug Instead of the Session

### Status

Accepted. Amends ADR 004: the session no longer stores an active tenant context.

### Context

The original design bound a session to a single active tenant. A user executed a `SelectTenant` command, the session stored a reference to the selected membership (`tenantContext`), and every tenant-scoped request relied on that stored state. The intent was "one tenant per device", with the device holding a single opaque token that points to a single session document.

This model proved problematic:

- **Mandatory Cache Invalidation:** `SelectTenant` mutates shared state that is also cached. A failed invalidation leaves a stale tenant context, so it cannot be treated as best-effort and every failure mode must be handled explicitly.
- **Cross-Tab Interference:** The session cookie is shared by all tabs of a browser profile. Switching tenants in one tab silently changes the context of every other tab, so a request can be executed against a tenant different from the one displayed in the UI.
- **Bounded Context Coupling:** Identity and Tenant are separate Bounded Contexts. Storing a membership reference in the Identity-owned session couples them, and Tenant-side events (e.g., membership suspension) would have to mutate sessions.

We evaluated the following alternatives:

- **Tenant Context in the Session (original design):** Rejected for the reasons above.
- **Tenant Reference in a Separate Cookie (e.g., `membershipId`):** Still shared across tabs. The value is client-controlled, so it must be re-verified against the session user on every request, and detecting tab conflicts requires additional machinery (e.g., an `X-Tenant` header compared with the cookie, returning `409` on mismatch).
- **Tenant Identifier in the Request Path:** The request describes its own context, so there is no selection state to store, synchronize, or invalidate.

### Decision

We decided to resolve the tenant context on every request from the URL slug. The session carries no tenant state.

Key implementation details:

- **Routing:** Tenant-scoped backend routes are mounted under `/api/t/:slug/...` and SPA routes under `/t/:slug/...`. The `t` prefix prevents collisions between slugs and top-level routes (e.g., `/login`, `/register`) and removes the need for a reserved-slug list.
- **Tenant Context Middleware:** A dedicated `tenantContext` step runs after `authGuard`. It resolves the slug to a tenant, then `(userId, tenantId)` to an active membership, and exposes `{ tenantId, membershipId, role }` to handlers. Handlers never operate on the slug itself.
- **Immutable Slug:** The slug is a unique, immutable public identifier. Tenants are archived rather than deleted, so a slug is never released or reassigned. Internally, the system continues to use `tenantId` as the identity.
- **Slug Is Not a Credential:** Access derives exclusively from the membership state, never from knowledge of the slug. A non-existent tenant and a tenant the user is not a member of produce the same `404 Not Found`, so tenant existence is not disclosed. `403 Forbidden` is reserved for failures after membership is established (role, membership state, archived organization), and `401 Unauthorized` for authentication failures.
- **Client Behavior:** The frontend reads the slug from router params and uses a single tenant-aware API helper that prefixes every tenant-scoped call. The slug is part of every tenant-scoped query key. The last used slug may be remembered client-side solely to redirect `/` to `/t/:slug`; it carries no authorization meaning.
- **Removed:** The `SelectTenant` command, the `Active(Tenant)` session state, the `tenantContext` field on `Session` (together with `setTenantContextSession`), and the previously considered `membershipId` cookie and `X-Tenant` conflict check.
- **Retained from ADR 004:** Exactly one opaque session token per device. Only the "one active tenant per device" constraint is dropped.

### Consequences

- **Positive:**
  - **Multi-Tab Safety:** Tabs can work in different tenants simultaneously without affecting each other, and a request can no longer run against a tenant other than the one it addresses.
  - **No Selection State:** There is nothing to select, synchronize, or invalidate. The request is self-describing, which keeps retries safe and idempotent.
  - **Deep Links:** URLs carry the tenant, so bookmarks, shared links, invitation e-mails, and notifications resolve to the correct organization.
  - **Cleaner Context Boundaries:** Identity remains unaware of organizations, and the session is not affected by Tenant-side events.
- **Negative:**
  - **Per-Request Resolution Cost:** Every tenant-scoped request must resolve the slug and the membership. This cost is addressed by the caching model in ADR 007.
  - **Permanent Slugs:** Renaming a tenant slug is not supported. If it becomes necessary, an alias and redirect history will be required. Archived tenants permanently occupy their slugs.
  - **Client Discipline:** Every tenant-scoped API call and query key must include the slug. A mistake causes client-side cache collisions or calls to the wrong tenant, although the server still enforces membership on every request.
  - **Ambiguous 404:** Merging "does not exist" and "not a member" hides tenant existence but makes diagnostics harder.
  - **Specification Updates Required:** `01-identity-context.md` (`Session.tenantContext`, `SelectTenant`, `Active(Tenant)`), `errors.md` (`SelectTenant`), `system-processes.md` (downgrading `TenantBound` sessions on suspension), the "active `TenantBound` session" requirement in `authZ-permission.md`, and the session description in ADR 004 must be updated accordingly.
