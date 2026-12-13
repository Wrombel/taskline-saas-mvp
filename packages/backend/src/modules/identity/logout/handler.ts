import { okAsync, type ResultAsync } from "neverthrow";
import { SESSION_STATUS } from "@project/shared";
import type { HashSessionToken } from "@project/shared";
import type { DatabaseError, MappingError, RawSessionToken } from "#infrastructure";
import type { SessionRepository } from "../_repo/session-repository.js";
import type { SessionStore } from "../_infra/redis/SessionStore.js";
import { logger } from "#logging";

type Dependencies = {
  hashToken: (token: RawSessionToken) => HashSessionToken;
  sessionRepository: Pick<SessionRepository, "revoke">;
  sessionStore: Pick<SessionStore, "set">;
};

export type LogoutHandler = (rawToken: RawSessionToken) => ResultAsync<void, DatabaseError | MappingError>;

export const createLogoutHandler =
  ({ hashToken, sessionRepository, sessionStore }: Dependencies): LogoutHandler =>
  (rawToken) => {
    const sessionHash = hashToken(rawToken);

    return sessionRepository.revoke(sessionHash).andThen((revokedSession) => {
      if (!revokedSession) return okAsync(undefined);
      return sessionStore
        .set(sessionHash, {
          sessionId: revokedSession.id,
          userId: revokedSession.userId,
          status: SESSION_STATUS.REVOKED,
          cachedSessionVersion: revokedSession.version,
          expiresAt: revokedSession.expiresAt,
          maxExpiresAt: revokedSession.maxExpiresAt,
        })
        .orElse((error) => {
          logger.warn({ err: error, sessionHash }, "Failed to invalidate session cache; continuing");
          return okAsync(undefined);
        })
        .map(() => undefined);
    });
  };
