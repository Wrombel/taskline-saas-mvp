import { MembershipSchema } from "@project/shared";
import type { z } from "zod";

export const MembershipAuthzContextSchema = MembershipSchema.pick({
  id: true,
  userId: true,
  tenantId: true,
  tenantRole: true,
  version: true,
  teamAccesses: true,
  status: true,
});

export type MembershipAuthzContext = z.infer<typeof MembershipAuthzContextSchema>;
