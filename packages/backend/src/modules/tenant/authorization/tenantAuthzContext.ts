import { z } from "zod";
import { PlanSchema, TenantIdSchema, TenantSlugSchema, TenantStateSchema } from "@project/shared";

export const TenantAuthzContextSchema = z.object({
  tenantId: TenantIdSchema,
  status: TenantStateSchema,
  plan: PlanSchema,
  version: z.number().int().nonnegative(),
  slug: TenantSlugSchema,
  name: z.string(),
});

export type TenantAuthzContext = z.infer<typeof TenantAuthzContextSchema>;
