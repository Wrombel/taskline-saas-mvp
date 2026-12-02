import { ok } from "neverthrow";
import type { Redis } from "ioredis";
import type { TenantId, UserId } from "@project/shared";
import { redisCall, parseRedisValue } from "#helpers";
import { MembershipRedisSchema } from "../../_persistence/membership.redis.js";
import type { MembershipStore } from "./MembershipStore.js";

const MEMBERSHIP_TTL_SECONDS = 300;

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
    return redisCall("set", key, () =>
      redis.set(key, JSON.stringify(membershipRedis), "EX", MEMBERSHIP_TTL_SECONDS),
    ).map(() => undefined);
  },
  invalidate: (tenantId, userId) => {
    const key = membershipKey(tenantId, userId);
    return redisCall("del", key, () => redis.del(key)).map(() => undefined);
  },
});
