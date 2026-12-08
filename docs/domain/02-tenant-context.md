# Domain Model Specification: Tenant context

```mermaid
flowchart LR
    classDef actor fill:#e1f5fe,stroke:#0288d1,stroke-width:2px;
    classDef command fill:#fff3e0,stroke:#f57c00,stroke-width:2px;
    classDef aggregate fill:#e8f5e9,stroke:#388e3c,stroke-width:2px;
    classDef event fill:#f3e5f5,stroke:#7b1fa2,stroke-width:2px;

    %% Aktorzy
    User(("👤 User")):::actor
    TenantOwner(("👑 TenantOwner")):::actor

    subgraph Tenant Context Boundary
        direction TB

        %% Komendy
        C1["CreateTenant"]:::command
        C2["ArchiveTenant"]:::command
        C3["AcceptInvitation"]:::command

        %% Agregaty
        A1[("Tenant Aggregate")]:::aggregate
        A2[("Membership Aggregate")]:::aggregate

        %% Zdarzenia
        E1["📢 TenantCreated"]:::event
        E2["📢 TenantArchived"]:::event
        E3["📢 MembershipCreated"]:::event
    end

    %% Przepływy
    User --> C1 --> A1 --> E1
    User --> C3 --> A2 --> E3
    TenantOwner --> C2 --> A1 --> E2
```

## 0. Purpose

This module implements the multi-tenant architecture and is responsible for **workspace isolation, membership management, and access control** (Authorization / RBAC). It acts as a bridge between global identity (_Identity Context_) and domain execution (_Collaboration Context_). It answers the question: _"Which Tenants does this user belong to, and what permissions do they hold within each?"_.

### Core Responsibilities

- **Tenant Lifecycle:** Managing the lifecycle of isolated Tenant spaces (Tenants).
- **Invariant Enforcement:** Guaranteeing strict business rules (e.g., maximum owned Tenants, single-owner constraints).
- **Onboarding & Access:** Handling user onboarding via invitations (`Invitations`) and establishing membership records (`Membership`).
- **Team Structuring:** Grouping users into functional units (`Teams`) within an Tenant.
- **Context Enrichment:** Elevating base identity sessions into execution contexts (_Tenant-bound Sessions_).

## 1. Actors

- **User**: An authenticated user within the system.
- **TenantOwner**: A User holding the `Owner` role for a specific Tenant.
- **TenantAdmin**: A User holding either the `Owner` or `Admin` role for a specific Tenant.
- **System**: Automated background processes or system handlers.

---

## 2. Aggregates & Invariants

### Tenant (Aggregate Root)

- `Tenant.id` must be unique.
- Tenant must always have **exactly one** `Active` Owner membership.
- `Tenant.archived == true` implies the Tenant is read-only.
- An archived Tenant cannot accept new memberships, create teams, or create projects.
- `Tenant.memberCount <= MAX_Tenant_MEMBERS`.
- Tenant owns every resource created within its boundaries.

---

### Membership (Aggregate Root)

- Represents the relationship between a single `User` and a single `Tenant`.
- `Membership(userId, TenantId)` pair must be unique.
- `Membership.role` ∈ `{Owner, Admin, Member}`.
- `Membership.state` ∈ `{Invited, Active, Suspended, Removed, Expired, Revoked}`.
- Only an `Active` membership can perform Tenant-scoped actions.
- The `Owner` membership must always remain `Active` and cannot transition to `Suspended` or `Removed` without transferring ownership first.
- A `Removed`, `Expired`, or `Revoked` membership cannot perform any actions.

---

## 3. State Machines

### Tenant

- **States:** `Draft`, `Active`, `Archived`
- **Transitions:**
  - `Draft` -> `Active` via `CreateTenant`
  - `Active` -> `Archived` via `ArchiveTenant`
  - `Archived` -> `Active` via `RestoreTenant`

---

### Membership (User ↔ Tenant)

```mermaid
%%{init: {'theme': 'dark'}}%%
flowchart TD
 classDef zielony fill:#9f9,stroke:#333,stroke-width:2px,color:#0a0a0a;
    Invited[Invited / Pending]

    Invited:::zielony -->|AcceptInvitation| Active[Active]
    Invited -->|ExpireInvitation| Expired[Expired]
    Invited -->|RevokeInvitation| Revoked[Revoked]

    Active -->|SuspendMembership| Suspended[Suspended]
    Active -->|RemoveMember / LeaveTenant| Removed[Removed]

    Suspended --->|RestoreMembership| Active
    Suspended -->|RemoveMember| Removed
```

- **States:** `Invited`, `Active`, `Suspended`, `Removed`, `Expired`, `Revoked`
- **Transitions:**
  - _(None)_ -> `Invited` via `CreateInvitation`
  - `Invited` -> `Active` via `AcceptInvitation`
  - `Invited` -> `Expired` via `ExpireInvitation` _(System process)_
  - `Invited` -> `Revoked` via `RevokeInvitation`
  - `Active` -> `Suspended` via `SuspendMembership`
  - `Suspended` -> `Active` via `RestoreMembership`
  - `Active` -> `Removed` via `RemoveMember` or `LeaveTenant`
  - `Suspended` -> `Removed` via `RemoveMember`

---

## 4. Commands

### Tenant Commands

```mermaid
flowchart TD
    subgraph Process1 ["1. Tenant REGISTRATION"]
        U1[User] -->|CreateTenant| Tenant[Tenant: Active]
        Tenant -->|Auto-creates| M_Owner[Membership: Owner / Active]
    end
```

#### Command: `CreateTenant`

- **Actor:** User
- **Target:** Tenant
- **Preconditions:**
  - `User.state == Active`
  - `User.ownershipCount < MAX_OWNED_TenantS`
- **Effects:**
  - Create `Tenant` (`state = Active`)
  - Create `Membership` (`userId = Actor.userId`, `role = Owner`, `state = Active`)
  - `User.ownershipCount += 1`
- **Emit:** `TenantCreated`, `MemberInvited` / `MembershipCreated`

#### Command: `ArchiveTenant`

- **Actor:** TenantOwner
- **Target:** Tenant
- **Preconditions:**
  - `Tenant.archived == false`
  - `Actor.membership.role == Owner`
  - `Actor.membership.state == Active`
- **Effects:**
  - `Tenant.archived = true`
- **Emit:** `TenantArchived`
- **Errors:** `AlreadyArchived`, `Unauthorized`

#### Command: `RestoreTenant`

- **Actor:** TenantOwner
- **Target:** Tenant
- **Preconditions:**
  - `Tenant.archived == true`
  - `Actor.membership.role == Owner`
  - `Actor.membership.state == Active`
- **Effects:**
  - `Tenant.archived = false`
- **Emit:** `TenantRestored`
- **Errors:** `NotArchived`, `OwnerInactive`

#### Command: `TransferOwnership`

- **Actor:** TenantOwner
- **Target:** Membership
- **Preconditions:**
  - `Tenant.archived == false`
  - `TargetMembership.role == Admin`
  - `TargetMembership.state == Active`
- **Effects:**
  - `CurrentOwnerMembership.role = Admin`
  - `TargetMembership.role = Owner`
- **Emit:** `OwnershipTransferred`
- **Errors:** `InvalidMembershipState`, `TargetMustBeAdmin`

---

### Membership Commands

```mermaid
flowchart TD
subgraph Process2 ["2. INVITATION PROCCESS"]
        Admin[TenantAdmin] -->|CreateInvitation| M_Inv[Membership: Invited]
        M_Inv -->|User: AcceptInvitation| M_Active[Membership: Active]
        M_Inv -->|System: ExpireInvitation| M_Exp[Membership: Expired]
        M_Inv -->|Admin: RevokeInvitation| M_Rev[Membership: Revoked]
    end
```

#### Command: `CreateInvitation`

- **Actor:** TenantAdmin
- **Target:** Membership
- **Preconditions:**
  - `Tenant.archived == false`
  - Target `User` exists in the system
  - `Membership(targetUserId, TenantId)` does not exist
  - `Tenant.memberCount < MAX_Tenant_MEMBERS`
- **Effects:**
  - Create `Membership` (`userId = targetUserId`, `role = AssignedRole`, `state = Invited`, `expiresAt = currentTime + TTL`)
- **Emit:** `MemberInvited`
- **Errors:** `MembershipAlreadyExists`, `TenantArchived`, `MemberLimitReached`

#### Command: `AcceptInvitation`

- **Actor:** User
- **Target:** Membership
- **Preconditions:**
  - `Membership.userId == Actor.userId`
  - `Membership.state == Invited`
  - `currentTime <= Membership.expiresAt`
  - `Tenant.archived == false`
- **Effects:**
  - `Membership.state = Active`
  - `Membership.acceptedAt = currentTime`
  - `Membership.expiresAt = null`
- **Emit:** `InvitationAccepted`
- **Errors:** `InvitationExpired`, `TenantArchived`, `InvalidMembershipState`

#### Command: `RevokeInvitation`

- **Actor:** TenantAdmin
- **Target:** Membership
- **Preconditions:**
  - `Tenant.archived == false`
  - `Membership.state == Invited`
- **Effects:**
  - `Membership.state = Revoked`
- **Emit:** `InvitationRevoked`
- **Errors:** `InvalidMembershipState`

#### Command: `ExpireInvitation` _(System Process)_

- **Actor:** System
- **Target:** Membership
- **Preconditions:**
  - `Membership.state == Invited`
  - `currentTime > Membership.expiresAt`
- **Effects:**
  - `Membership.state = Expired`
- **Emit:** `InvitationExpired`

#### Command: `ChangeTenantRole`

- **Actor:** TenantAdmin
- **Target:** Membership
- **Preconditions:**
  - `Tenant.archived == false`
  - `TargetMembership.state == Active`
  - `TargetMembership.role != Owner`
  - `Actor` has sufficient permissions
  - `NewRole` ∈ `{Admin, Member}`
- **Effects:**
  - `TargetMembership.role = NewRole`
- **Emit:** `TenantRoleChanged`
- **Errors:** `CannotChangeOwnerRole`, `InsufficientPermissions`

#### Command: `SuspendMembership`

- **Actor:** TenantAdmin
- **Target:** Membership
- **Preconditions:**
  - `Tenant.archived == false`
  - `TargetMembership.state == Active`
  - `TargetMembership.role != Owner`
- **Effects:**
  - `TargetMembership.state = Suspended`
- **Emit:** `MembershipSuspended`
- **Errors:** `CannotSuspendOwner`, `AlreadySuspended`

#### Command: `RestoreMembership`

- **Actor:** TenantAdmin
- **Target:** Membership
- **Preconditions:**
  - `Tenant.archived == false`
  - `TargetMembership.state == Suspended`
- **Effects:**
  - `TargetMembership.state = Active`
- **Emit:** `MembershipRestored`
- **Errors:** `InvalidMembershipState`

#### Command: `RemoveMember`

- **Actor:** TenantAdmin
- **Target:** Membership
- **Preconditions:**
  - `Tenant.archived == false`
  - `TargetMembership.state` ∈ `{Active, Suspended}`
  - `TargetMembership.role != Owner`
- **Effects:**
  - `TargetMembership.state = Removed`
- **Emit:** `MemberRemoved`
- **Errors:** `CannotRemoveOwner`, `AlreadyRemoved`

#### Command: `LeaveTenant`

- **Actor:** User
- **Target:** Membership
- **Preconditions:**
  - `Membership.userId == Actor.userId`
  - `Membership.state == Active`
  - `Membership.role != Owner`
- **Effects:**
  - `Membership.state = Removed`
- **Emit:** `UserLeftTenant`
- **Errors:** `OwnerMustTransferOwnershipFirst`

---

## 5. Domain Events

### Tenant Events

- **`TenantCreated`**  
  _Payload:_ `TenantId`, `ownerUserId`
- **`TenantArchived`**  
  _Payload:_ `TenantId`
- **`TenantRestored`**  
  _Payload:_ `TenantId`
- **`OwnershipTransferred`**  
  _Payload:_ `TenantId`, `previousOwnerUserId`, `newOwnerUserId`

---

### Membership Events

- **`MemberInvited`**  
  _Payload:_ `membershipId`, `TenantId`, `userId`, `role`, `expiresAt`
- **`InvitationAccepted`**  
  _Payload:_ `membershipId`, `TenantId`, `userId`
- **`InvitationRevoked`**  
  _Payload:_ `membershipId`, `TenantId`, `userId`
- **`InvitationExpired`**  
  _Payload:_ `membershipId`, `TenantId`, `userId`
- **`TenantRoleChanged`**  
  _Payload:_ `membershipId`, `TenantId`, `userId`, `oldRole`, `newRole`
- **`MembershipSuspended`**  
  _Payload:_ `membershipId`, `TenantId`, `userId`
- **`MembershipRestored`**  
  _Payload:_ `membershipId`, `TenantId`, `userId`
- **`MemberRemoved`**  
  _Payload:_ `membershipId`, `TenantId`, `userId`
- **`UserLeftTenant`**  
  _Payload:_ `membershipId`, `TenantId`, `userId`
