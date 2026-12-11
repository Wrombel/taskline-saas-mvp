import { z } from "zod";
import { sanitizedEmailSchema } from "../_helpers/sanitizedEmail.js";

export const AddInvitationRequestSchema = z.object({
  email: sanitizedEmailSchema,
});

export type AddInvitationRequest = z.infer<typeof AddInvitationRequestSchema>;
