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

export type Role = keyof typeof ROLE_PERMISSIONS;
export type RolePermission = (typeof ROLE_PERMISSIONS)[Role][number];

export const roleGrantsPermission = (role: Role, required: Action): boolean =>
  ROLE_PERMISSIONS[role].some((grant) => grant === required);
