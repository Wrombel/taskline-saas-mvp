import type { ResultAsync } from "neverthrow";
import type { RedisStoreError } from "#infrastructure";
import type { TenantSlug } from "@project/shared";
import type { TenantRedis } from "../../_persistence/tenant.redis.js";

export type TenantStore = {
  get(slug: TenantSlug): ResultAsync<TenantRedis | null, RedisStoreError>;
  set(slug: TenantSlug, tenantRedis: TenantRedis): ResultAsync<void, RedisStoreError>;
  invalidate(slug: TenantSlug): ResultAsync<void, RedisStoreError>;
};
