import { z } from "zod";

/** Actions that can be authorized within a tenant. */
export const Action = {
  TenantRead: "tenant.read",
  TenantUpdate: "tenant.update",
  TenantArchive: "tenant.archive",
  TenantLeave: "tenant.leave",
  OwnershipTransfer: "ownership.transfer",
  MembershipRead: "membership.read",
  MembershipSuspend: "membership.suspend",
  MembershipRestore: "membership.restore",
  MembershipRemove: "membership.remove",
  MembershipChangeRole: "membership.changeRole",
  InvitationCreate: "invitation.create",
  InvitationAccept: "invitation.accept",
} as const;

export type Action = (typeof Action)[keyof typeof Action];

export const ActionSchema = z.enum(Action);
