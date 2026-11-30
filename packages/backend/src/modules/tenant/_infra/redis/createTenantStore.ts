import { ok } from "neverthrow";
import type { Redis } from "ioredis";
import type { TenantSlug } from "@project/shared";
import { redisCall, parseRedisValue } from "#helpers";
import { TenantRedisSchema } from "../../_persistence/tenant.redis.js";
import type { TenantStore } from "./TenantStore.js";

const TENANT_TTL_SECONDS = 300;

export const tenantKey = (slug: TenantSlug) => `tenant:${slug}`;

export const createTenantStore = (redis: Redis): TenantStore => ({
  get: (slug) => {
    const key = tenantKey(slug);
    return redisCall("get", key, () => redis.get(key)).andThen((raw) =>
      raw === null ? ok(null) : parseRedisValue(key, raw, TenantRedisSchema),
    );
  },
  set: (slug, tenantRedis) => {
    const key = tenantKey(slug);
    return redisCall("set", key, () => redis.set(key, JSON.stringify(tenantRedis), "EX", TENANT_TTL_SECONDS)).map(
      () => undefined,
    );
  },
  invalidate: (slug) => {
    const key = tenantKey(slug);
    return redisCall("del", key, () => redis.del(key)).map(() => undefined);
  },
});
