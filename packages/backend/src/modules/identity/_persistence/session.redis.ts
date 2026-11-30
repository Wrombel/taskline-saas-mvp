import { z } from "zod";
import { SessionIdSchema, UserIdSchema } from "@project/shared";
import { SessionVersionSchema } from "@project/shared";
export const SessionRedisSchema = z.object({
  sessionId: SessionIdSchema,
  userId: UserIdSchema,
  cachedSessionVersion: SessionVersionSchema,
  expiresAt: z.coerce.date(),
  maxExpiresAt: z.coerce.date(),
});

export type SessionRedis = z.infer<typeof SessionRedisSchema>;
