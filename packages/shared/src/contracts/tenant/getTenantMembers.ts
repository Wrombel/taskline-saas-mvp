import { z } from "zod";
import { MembershipIdSchema, UserIdSchema } from "../../domain/_identity.js";
import { MembershipStateSchema } from "../../domain/_states.js";
import { TenantRoleSchema } from "../../domain/membership.js";

export const GetTenantMemberSchema = z.object({
  membershipId: MembershipIdSchema,
  userId: UserIdSchema,
  email: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  tenantRole: TenantRoleSchema,
  membershipStatus: MembershipStateSchema,
});

export type GetTenantMember = z.infer<typeof GetTenantMemberSchema>;

export const GetTenantMembersSchema = z.array(GetTenantMemberSchema);

export type GetTenantMembers = z.infer<typeof GetTenantMembersSchema>;
