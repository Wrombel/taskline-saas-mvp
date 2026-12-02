import type { ResultAsync } from "neverthrow";
import type { RedisStoreError } from "#infrastructure";
import type { TenantId, UserId } from "@project/shared";
import type { MembershipRedis } from "../../_persistence/membership.redis.js";

export type MembershipStore = {
  get(tenantId: TenantId, userId: UserId): ResultAsync<MembershipRedis | null, RedisStoreError>;
  set(tenantId: TenantId, userId: UserId, membershipRedis: MembershipRedis): ResultAsync<void, RedisStoreError>;
  invalidate(tenantId: TenantId, userId: UserId): ResultAsync<void, RedisStoreError>;
};
