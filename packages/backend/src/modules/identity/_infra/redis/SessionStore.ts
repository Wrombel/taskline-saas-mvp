import { ResultAsync } from "neverthrow";
import type { RedisStoreError } from "#infrastructure";
import type { HashSessionToken, SessionState } from "@project/shared";
import type { SessionRedis } from "../../_persistence/session.redis.js";
export type SessionStore = {
  get(hash: HashSessionToken): ResultAsync<SessionRedis | null, RedisStoreError>;
  set(hash: HashSessionToken, sessionRedis: SessionRedis): ResultAsync<SessionState, RedisStoreError>;
};
