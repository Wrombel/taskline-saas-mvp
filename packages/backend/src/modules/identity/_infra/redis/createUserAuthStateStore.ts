import { ok } from "neverthrow";
import type { Redis } from "ioredis";
import { SessionVersion } from "@project/shared";
import type { UserId } from "@project/shared";
import { redisCall, parseRedisValue } from "#helpers";
import { AuthStateSchema } from "../../authenticate/auth-state.js";
import type { AuthState } from "../../authenticate/auth-state.js";
import type { UserAuthStateStore } from "./UserAuthStateStore.js";

const USER_AUTH_STATE_TTL_SECONDS = 300;
export const userAuthStateKey = (userId: UserId) => `auth:user-state:${userId}`;

const SET_IF_VERSION_IS_CURRENT = `
local incoming = cjson.decode(ARGV[1])
local current = redis.call('GET', KEYS[1])
if current then
  local cached = cjson.decode(current)
  if tonumber(cached.sessionVersion) > tonumber(incoming.sessionVersion) then return 0 end
end
redis.call('SET', KEYS[1], ARGV[1], 'EX', ARGV[2])
return 1
`;

export const createUserAuthStateStore = (redis: Redis): UserAuthStateStore => ({
  get: (userId) => {
    const key = userAuthStateKey(userId);
    return redisCall("get", key, () => redis.get(key)).andThen((raw) => {
      if (raw === null) return ok(null);
      return parseRedisValue(key, raw, AuthStateSchema).map((parsed) => ({
        status: parsed.status,
        sessionVersion: SessionVersion(parsed.sessionVersion),
      }));
    });
  },
  set: (userId, authState) => {
    const key = userAuthStateKey(userId);
    return redisCall("eval", key, () =>
      redis.eval(SET_IF_VERSION_IS_CURRENT, 1, key, JSON.stringify(authState), USER_AUTH_STATE_TTL_SECONDS),
    ).map((result) => result === 1);
  },
});
