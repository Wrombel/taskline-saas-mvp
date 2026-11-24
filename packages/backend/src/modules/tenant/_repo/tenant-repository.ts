import type { ResultAsync } from "neverthrow";
import type { Tenant, TenantSlug } from "@project/shared";
import type { DatabaseError } from "#infrastructure";
import type { ClientSession } from "mongodb";

export type TenantRepository = {
  createTenant(tenant: Tenant, session?: ClientSession): ResultAsync<void, DatabaseError>;
  existsBySlug(slug: TenantSlug): ResultAsync<boolean, DatabaseError>;
};
