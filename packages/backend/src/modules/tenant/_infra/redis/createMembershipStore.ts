import { ok } from "neverthrow";
import type { Redis } from "ioredis";
import type { TenantId, UserId } from "@project/shared";
import { redisCall, parseRedisValue } from "#helpers";
import { MembershipRedisSchema } from "../../_persistence/membership.redis.js";
import type { MembershipStore } from "./MembershipStore.js";

const MEMBERSHIP_TTL_SECONDS = 300;
const SET_IF_VERSION_IS_CURRENT = `
local incoming = cjson.decode(ARGV[1])
local incomingVersion = tonumber(incoming.version)
local raw = redis.call('GET', KEYS[1])

if raw then
  local current = cjson.decode(raw)
  local currentVersion = tonumber(current.version)
  if currentVersion and incomingVersion < currentVersion then return 0 end
end

redis.call('SET', KEYS[1], ARGV[1], 'EX', ARGV[2])
return 1
`;

export const membershipKey = (tenantId: TenantId, userId: UserId) => `membership:${tenantId}:${userId}`;

export const createMembershipStore = (redis: Redis): MembershipStore => ({
  get: (tenantId, userId) => {
    const key = membershipKey(tenantId, userId);
    return redisCall("get", key, () => redis.get(key)).andThen((raw) =>
      raw === null ? ok(null) : parseRedisValue(key, raw, MembershipRedisSchema),
    );
  },
  set: (tenantId, userId, membershipRedis) => {
    const key = membershipKey(tenantId, userId);
    return redisCall("eval", key, () =>
      redis.eval(SET_IF_VERSION_IS_CURRENT, 1, key, JSON.stringify(membershipRedis), MEMBERSHIP_TTL_SECONDS),
    ).map((result) => result === 1);
  },
});
