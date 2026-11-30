import type { ResultAsync } from "neverthrow";
import type { RedisStoreError } from "#infrastructure";
import type { TenantSlug, UserId } from "@project/shared";
import type { MembershipRedis } from "../../_persistence/membership.redis.js";

export type MembershipStore = {
  get(slug: TenantSlug, userId: UserId): ResultAsync<MembershipRedis | null, RedisStoreError>;
  set(slug: TenantSlug, userId: UserId, membershipRedis: MembershipRedis): ResultAsync<void, RedisStoreError>;
  invalidate(slug: TenantSlug, userId: UserId): ResultAsync<void, RedisStoreError>;
};
