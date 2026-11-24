import { z } from "zod";
import { MembershipIdSchema, TenantIdSchema } from "../../domain/_identity.js";
import { MembershipStateSchema } from "../../domain/_states.js";
import { TenantSlugSchema } from "../../domain/tenant.js";
import { TenantRoleSchema } from "../../domain/membership.js";

export const GetUserMembershipSchema = z.object({
  membershipId: MembershipIdSchema,
  tenantId: TenantIdSchema,
  tenantRole: TenantRoleSchema,
  tenantSlug: TenantSlugSchema,
  tenantName: z.string(),
  membershipStatus: MembershipStateSchema,
  invitationExpiresAt: z.date().nullable(),
});

export type GetUserMembership = z.infer<typeof GetUserMembershipSchema>;

export const GetUserMembershipsSchema = z.array(GetUserMembershipSchema);

export type GetUserMemberships = z.infer<typeof GetUserMembershipsSchema>;
