import type { SessionId, UserId } from "@project/shared";

export type AuthContext = {
  userId: UserId;
  sessionId: SessionId;
};
