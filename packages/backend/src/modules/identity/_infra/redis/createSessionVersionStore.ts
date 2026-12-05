import { ok } from "neverthrow";
import type { Redis } from "ioredis";
import { SessionVersion, SessionVersionSchema } from "@project/shared";
import type { UserId } from "@project/shared";
import { redisCall, parseRedisValue } from "#helpers";
import type { SessionVersionStore } from "./SessionVersionStore.js";

const SESSION_VERSION_TTL_SECONDS = 300;

export const sessionVersionKey = (userId: UserId) => `auth:session-version:${userId}`;

const SET_IF_GREATER_OR_EQUAL = `
local cur = redis.call('GET', KEYS[1])
local next = tonumber(ARGV[1])
if (not cur) or (tonumber(cur) <= next) then
  redis.call('SET', KEYS[1], ARGV[1], 'EX', ARGV[2])
  return 1
end
return 0
`;

export const createSessionVersionStore = (redis: Redis): SessionVersionStore => ({
  get: (userId) => {
    const key = sessionVersionKey(userId);
    return redisCall("get", key, () => redis.get(key)).andThen((raw) =>
      raw === null
        ? ok(null)
        : parseRedisValue(key, raw, SessionVersionSchema).map((version) => SessionVersion(version)),
    );
  },
  set: (userId, version) => {
    const key = sessionVersionKey(userId);
    return redisCall("eval", key, () =>
      redis.eval(SET_IF_GREATER_OR_EQUAL, 1, key, version, SESSION_VERSION_TTL_SECONDS),
    ).map((result) => result === 1);
  },
});
