import { z } from "zod";
import { SessionIdSchema, UserIdSchema } from "@project/shared";
import { SessionStateSchema, SessionVersionSchema } from "@project/shared";
const EpochMsToDate = z.coerce.number().pipe(z.coerce.date());
export const SessionRedisSchema = z.object({
  sessionId: SessionIdSchema,
  userId: UserIdSchema,
  status: SessionStateSchema,
  cachedSessionVersion: SessionVersionSchema,
  expiresAt: EpochMsToDate,
  maxExpiresAt: EpochMsToDate,
});

export type SessionRedis = z.infer<typeof SessionRedisSchema>;
