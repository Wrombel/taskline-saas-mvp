import { ResultAsync, okAsync } from "neverthrow";
import { SESSION_STATUS, USER_STATUS } from "@project/shared";
import type { UserState } from "@project/shared";
import type { HashSessionToken } from "@project/shared";
import type { RawSessionToken } from "#infrastructure";
import type { Session } from "@project/shared";
import type { AuthContext } from "./auth-context.js";
import type { SessionFactory } from "../_domain/session/session.js";
import type { SessionRepository } from "../_repo/session-repository.js";
import type { UserRepository } from "../_repo/user-repository.js";
import type { SessionStore } from "../_infra/redis/SessionStore.js";
import type { SessionRedis } from "../_persistence/session.redis.js";
import type { UserAuthStateStore } from "../_infra/redis/UserAuthStateStore.js";
import type { AuthState } from "./auth-state.js";

type AuthenticateResult = {
  authContext: AuthContext;
};

const AUTHENTICATABLE_USER_STATUSES: UserState[] = [USER_STATUS.ACTIVE, USER_STATUS.UNVERIFIED];

export type AuthError = { _tag: "AuthenticationUnavailable"; cause: unknown };

type AuthenticatedSession = Pick<Session, "id" | "userId" | "version" | "status" | "expiresAt" | "maxExpiresAt">;

const toAuthError = (cause: unknown): AuthError => ({
  _tag: "AuthenticationUnavailable",
  cause,
});

const fromCache = (cached: SessionRedis): AuthenticatedSession => ({
  id: cached.sessionId,
  userId: cached.userId,
  status: cached.status,
  version: cached.cachedSessionVersion,
  expiresAt: cached.expiresAt,
  maxExpiresAt: cached.maxExpiresAt,
});

const toCache = (session: AuthenticatedSession): SessionRedis => ({
  sessionId: session.id,
  userId: session.userId,
  status: session.status,
  cachedSessionVersion: session.version,
  expiresAt: session.expiresAt,
  maxExpiresAt: session.maxExpiresAt,
});

type Dependencies = {
  hashToken: (token: RawSessionToken) => HashSessionToken;
  sessionStore: SessionStore;
  sessionRepository: Pick<SessionRepository, "findActiveByHash" | "slide">;
  userRepository: Pick<UserRepository, "findAuthState">;
  userAuthStateStore: UserAuthStateStore;
  now: () => Date;
  calculateSlidingExpiration: SessionFactory["calculateSlidingExpiration"];
};
export type Authenticate = (rawToken: RawSessionToken) => ResultAsync<AuthenticateResult | null, AuthError>;

export const createAuthenticateSessionUseCase =
  (deps: Dependencies): Authenticate =>
  (rawToken) => {
    const hash = deps.hashToken(rawToken);
    const now = deps.now();
    return deps.sessionStore
      .get(hash)
      .mapErr(toAuthError)
      .andThen((cached) =>
        cached
          ? okAsync(fromCache(cached))
          : deps.sessionRepository
              .findActiveByHash(hash, now)
              .mapErr(toAuthError)
              .andThen((session) => okAsync(session)),
      )
      .andThen((resolved) => {
        if (!resolved) return okAsync(null);

        const session = resolved;
        if (session.status !== SESSION_STATUS.ACTIVE) return okAsync(null);

        if (session.expiresAt <= now || session.maxExpiresAt <= now) {
          return okAsync(null);
        }

        const findUserAuthState = () =>
          deps.userRepository.findAuthState(session.userId).andThen((user) => {
            if (!user) return okAsync(null);
            return deps.userAuthStateStore
              .set(session.userId, user)
              .orElse(() => okAsync(false))
              .map(() => user);
          });

        return deps.userAuthStateStore
          .get(session.userId)
          .orElse(() => okAsync(null))
          .andThen((cachedUser) => (cachedUser ? okAsync(cachedUser) : findUserAuthState()))
          .mapErr(toAuthError)
          .andThen((user: AuthState | null) => {
            if (
              !user ||
              user.sessionVersion !== session.version ||
              !AUTHENTICATABLE_USER_STATUSES.includes(user.status)
            ) {
              return okAsync(null);
            }

            const nextExpiresAt = deps.calculateSlidingExpiration(session, now);
            const slideAttempted = nextExpiresAt !== null;

            const persistSliding = slideAttempted
              ? deps.sessionRepository
                  .slide(session.id, nextExpiresAt, now)
                  .mapErr(toAuthError)
                  .map((updated) =>
                    updated
                      ? { current: { ...session, expiresAt: nextExpiresAt }, slid: true }
                      : { current: session, slid: false },
                  )
              : okAsync({ current: session, slid: false });

            return persistSliding.andThen(({ current }) => {
              return deps.sessionStore
                .set(hash, toCache(current))
                .mapErr(toAuthError)
                .andThen((state) =>
                  state === SESSION_STATUS.ACTIVE
                    ? okAsync({
                        authContext: { userId: current.userId, sessionId: current.id, userState: user.status },
                      })
                    : okAsync(null),
                );
            });
          });
      });
  };
