import { redisCall, parseRedisValue } from "#helpers";
import { err, ok } from "neverthrow";
import { SessionRedisSchema } from "../../_persistence/session.redis.js";
import { SessionStateSchema } from "@project/shared";
import type { Redis } from "ioredis";
import type { HashSessionToken } from "@project/shared";
import type { SessionStore } from "./SessionStore.js";
const SESSION_TTL_SECONDS = 300;
const SET_SESSION_CACHE = `
local inc = cjson.decode(ARGV[1])
local ttl = tonumber(ARGV[2])

local raw = redis.call('GET', KEYS[1])
if raw then
  local cur = cjson.decode(raw)
  inc.cachedSessionVersion = math.max(inc.cachedSessionVersion, cur.cachedSessionVersion)
  inc.expiresAt = math.max(inc.expiresAt, cur.expiresAt)
  if cur.status == 'revoked' then inc.status = 'revoked' end

  local pttl = redis.call('PTTL', KEYS[1])
  if pttl == -2 then return 'expired' end
  if pttl >= 0 then ttl = math.min(ttl, pttl) end
end

local time = redis.call('TIME')
local now = time[1] * 1000 + math.floor(time[2] / 1000)
ttl = math.min(ttl, inc.expiresAt - now, inc.maxExpiresAt - now)

if ttl <= 0 then return 'expired' end

redis.call('SET', KEYS[1], cjson.encode(inc), 'PX', ttl)
return inc.status
`;

export const sessionKey = (hash: HashSessionToken) => `auth:session:${hash}`;

export const createSessionStore = (redis: Redis): SessionStore => ({
  get: (hash) => {
    const key = sessionKey(hash);
    return redisCall("get", key, () => redis.get(key)).andThen((raw) =>
      raw === null ? ok(null) : parseRedisValue(key, raw, SessionRedisSchema),
    );
  },
  set: (hash, sessionRedis) => {
    const key = sessionKey(hash);
    const serialized = JSON.stringify({
      ...sessionRedis,
      expiresAt: sessionRedis.expiresAt.getTime(),
      maxExpiresAt: sessionRedis.maxExpiresAt.getTime(),
    });
    return redisCall("eval", key, () =>
      redis.eval(SET_SESSION_CACHE, 1, key, serialized, SESSION_TTL_SECONDS * 1000),
    ).andThen((result) => {
      const state = SessionStateSchema.safeParse(result);
      return state.success
        ? ok(state.data)
        : err({ type: "REDIS_VALUE_INVALID" as const, key, cause: state.error });
    });
  },
});
