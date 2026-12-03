import { z } from "zod";
import { ActionSchema } from "../../domain/_action.js";
import { TenantStateSchema } from "../../domain/_states.js";

export const GetTenantActionsSchema = z.object({
  tenant: z.object({
    name: z.string(),
    state: TenantStateSchema,
  }),
  actions: z.array(ActionSchema),
});

export type GetTenantActions = z.infer<typeof GetTenantActionsSchema>;
