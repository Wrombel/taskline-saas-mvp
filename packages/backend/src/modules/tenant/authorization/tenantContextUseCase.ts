import { errAsync, okAsync } from "neverthrow";
import type { ResultAsync } from "neverthrow";
import { createUnauthorizedError } from "@project/shared";
import type { TenantSlug, UserId } from "@project/shared";
import type { DatabaseError, MappingError, RedisStoreError } from "#infrastructure";
import type { TenantRepository } from "../_repo/tenant-repository.js";
import type { MembershipRepository } from "../_repo/membership-repository.js";
import type { TenantStore } from "../_infra/redis/TenantStore.js";
import type { MembershipStore } from "../_infra/redis/MembershipStore.js";
import type { TenantAuthzContext } from "./tenantAuthzContext.js";
import type { MembershipAuthzContext } from "./membershipAuthzContext.js";
import type { Role } from "./role-permissions.js";

export type TenantContext = {
  tenant: TenantAuthzContext;
  membership: Omit<MembershipAuthzContext, "tenantRole"> & { tenantRole: Role };
};

type TenantContextError = DatabaseError | MappingError | RedisStoreError | ReturnType<typeof createUnauthorizedError>;

type Dependencies = {
  tenantStore: Pick<TenantStore, "get" | "set">;
  membershipStore: Pick<MembershipStore, "get" | "set">;
  tenantRepository: Pick<TenantRepository, "tenantAuthzContextBySlug">;
  membershipRepository: Pick<MembershipRepository, "findMembershipAuthzContext">;
};

export const createTenantContextUseCase = ({
  tenantStore,
  membershipStore,
  tenantRepository,
  membershipRepository,
}: Dependencies) =>
  (slug: TenantSlug, userId: UserId): ResultAsync<TenantContext, TenantContextError> =>
    tenantStore.get(slug).andThen((cachedTenant) => {
      const tenantResult = cachedTenant
        ? okAsync({
            tenantId: cachedTenant.tenantId,
            status: cachedTenant.status,
            slug: cachedTenant.slug,
            name: cachedTenant.name,
          } satisfies TenantAuthzContext)
        : tenantRepository.tenantAuthzContextBySlug(slug).andThen((tenant) => {
            if (!tenant) {
              return errAsync(createUnauthorizedError("Tenant is unavailable."));
            }
            return tenant.status === "active" ? tenantStore.set(slug, tenant).map(() => tenant) : okAsync(tenant);
          });

      return tenantResult.andThen((tenant) =>
        membershipStore.get(tenant.tenantId, userId).andThen((cachedMembership) => {
          const membershipResult = cachedMembership
            ? okAsync(cachedMembership)
            : membershipRepository.findMembershipAuthzContext(tenant.tenantId, userId).andThen((membership) => {
                if (!membership) {
                  return errAsync(createUnauthorizedError("Tenant membership required."));
                }
                return membership.status === "active"
                  ? membershipStore.set(tenant.tenantId, userId, membership).map(() => membership)
                  : okAsync(membership);
              });

          return membershipResult.andThen((membership) => {
            const isReadOnly = tenant.status !== "active" && membership.tenantRole === "TenantOwner";
            if (tenant.status !== "active" && !isReadOnly) {
              return errAsync(createUnauthorizedError("Tenant is unavailable."));
            }
            const tenantRole: Role = isReadOnly ? "TenantViewer" : membership.tenantRole;
            return okAsync({ tenant, membership: { ...membership, tenantRole } });
          });
        }),
      );
    });
