import type { SessionId, UserId, UserState } from "@project/shared";

export type AuthContext = {
  userId: UserId;
  sessionId: SessionId;
  userState: UserState;
};
