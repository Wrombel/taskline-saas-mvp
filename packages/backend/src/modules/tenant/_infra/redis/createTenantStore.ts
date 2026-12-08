import { ok } from "neverthrow";
import type { Redis } from "ioredis";
import type { TenantSlug } from "@project/shared";
import { redisCall, parseRedisValue } from "#helpers";
import { TenantRedisSchema } from "../../_persistence/tenant.redis.js";
import type { TenantStore } from "./TenantStore.js";

const TENANT_TTL_SECONDS = 300;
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
    return redisCall("eval", key, () =>
      redis.eval(SET_IF_VERSION_IS_CURRENT, 1, key, JSON.stringify(tenantRedis), TENANT_TTL_SECONDS),
    ).map((result) => result === 1);
  },
});
