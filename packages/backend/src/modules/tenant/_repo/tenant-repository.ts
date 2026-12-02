import type { ResultAsync } from "neverthrow";
import type { Tenant, TenantSlug } from "@project/shared";
import type { DatabaseError } from "#infrastructure";
import type { ClientSession } from "mongodb";
import type { TenantAuthzContext } from "../authorization/tenantAuthzContext.js";

export type TenantRepository = {
  createTenant(tenant: Tenant, session?: ClientSession): ResultAsync<void, DatabaseError>;
  existsBySlug(slug: TenantSlug): ResultAsync<boolean, DatabaseError>;
  tenantAuthzContextBySlug(slug: TenantSlug): ResultAsync<TenantAuthzContext | null, DatabaseError>;
};
