import { Action } from "@project/shared";

/** Static tenant-domain permissions by effective role. */
export const ROLE_PERMISSIONS = {
  TenantOwner: [
    Action.TenantRead,
    Action.TenantUpdate,
    Action.TenantArchive,
    Action.TenantLeave,
    Action.OwnershipTransfer,
    Action.MembershipRead,
    Action.MembershipSuspend,
    Action.MembershipRestore,
    Action.MembershipRemove,
    Action.MembershipChangeRole,
    Action.InvitationCreate,
    Action.InvitationAccept,
  ],
  TenantAdmin: [
    Action.TenantRead,
    Action.MembershipRead,
    Action.MembershipSuspend,
    Action.MembershipRestore,
    Action.MembershipRemove,
    Action.MembershipChangeRole,
    Action.InvitationCreate,
  ],
  TenantMember: [
    Action.TenantRead,
    Action.MembershipRead,
    Action.InvitationAccept,
    Action.TenantLeave,
  ],
  TenantViewer: [Action.TenantRead],
} as const;

/** Restrictive tenant-domain permissions for users whose identity is unverified. */
export const UNVERIFIED_USER_PERMISSIONS = [
  Action.TenantRead,
  Action.MembershipRead,
] as const;

export type Role = keyof typeof ROLE_PERMISSIONS;
export type RolePermission = (typeof ROLE_PERMISSIONS)[Role][number];
export type UnverifiedUserPermission = (typeof UNVERIFIED_USER_PERMISSIONS)[number];

export const roleGrantsPermission = (role: Role, required: Action): boolean =>
  ROLE_PERMISSIONS[role].some((grant) => grant === required);

export const unverifiedUserGrantsPermission = (required: Action): boolean =>
  UNVERIFIED_USER_PERMISSIONS.some((grant) => grant === required);
