import { ResultAsync } from "neverthrow";
import type { Collection } from "mongodb";
import type { ClientSession } from "mongodb";
import { createDatabaseError } from "#infrastructure";
import type { DatabaseError } from "#infrastructure";
import { TenantMapper } from "../_persistence/tenant.mapper.js";
import { TenantId } from "@project/shared";
import type { Tenant, TenantSlug } from "@project/shared";
import type { TenantDb } from "../_persistence/tenant.db.js";
import type { TenantRepository } from "./tenant-repository.js";
import type { TenantAuthzContext } from "../authorization/tenantAuthzContext.js";

type Dependencies = {
  tenantsCollection: Collection<TenantDb>;
};

export const tenantExistsBySlug = (
  collection: Collection<TenantDb>,
  slug: TenantSlug,
): ResultAsync<boolean, DatabaseError> =>
  ResultAsync.fromPromise(collection.findOne({ slug }, { projection: { _id: 1 } }), createDatabaseError).map(
    (tenantDb) => !!tenantDb,
  );

export const tenantAuthzContextBySlug = (
  collection: Collection<TenantDb>,
  slug: TenantSlug,
): ResultAsync<TenantAuthzContext | null, DatabaseError> =>
  ResultAsync.fromPromise(
    collection.findOne({ slug }, { projection: { _id: 1, slug: 1, name: 1, status: 1, plan: 1, version: 1 } }),
    createDatabaseError,
  ).map((tenantDb) =>
    tenantDb
      ? {
          tenantId: TenantId(tenantDb._id.toString()),
          slug: tenantDb.slug as TenantSlug,
          name: tenantDb.name,
          status: tenantDb.status,
          plan: tenantDb.plan,
          version: tenantDb.version,
        }
      : null,
  );

export const createTenantRepository = ({ tenantsCollection }: Dependencies): TenantRepository => ({
  createTenant: (tenant: Tenant, session?: ClientSession) => {
    const tenantDb: TenantDb = TenantMapper.toDocument(tenant);
    return ResultAsync.fromPromise(
      tenantsCollection.insertOne(tenantDb, session ? { session } : undefined),
      createDatabaseError,
    ).map(() => undefined);
  },
  existsBySlug: (slug) => tenantExistsBySlug(tenantsCollection, slug),
  tenantAuthzContextBySlug: (slug) => tenantAuthzContextBySlug(tenantsCollection, slug),
});
