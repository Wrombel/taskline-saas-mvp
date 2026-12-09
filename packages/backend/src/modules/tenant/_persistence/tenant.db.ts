import { z } from "zod";
import { PlanSchema, TenantStateSchema } from "@project/shared";
import { ObjectId } from "mongodb";
export const TenantDbSchema = z.object({
  _id: z.instanceof(ObjectId),
  slug: z.string(),
  name: z.string(),
  version: z.number().int().nonnegative(),
  memberCount: z.number().int().nonnegative(),
  status: TenantStateSchema,
  plan: PlanSchema,
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type TenantDb = z.infer<typeof TenantDbSchema>;
