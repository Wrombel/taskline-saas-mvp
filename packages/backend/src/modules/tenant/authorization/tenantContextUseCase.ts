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
import { TENANT_STATUS, MEMBERSHIP_STATUS, TENANT_ROLE, TENANT_DYNAMIC_ROLE } from "@project/shared";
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

export const createTenantContextUseCase =
  ({ tenantStore, membershipStore, tenantRepository, membershipRepository }: Dependencies) =>
  (slug: TenantSlug, userId: UserId): ResultAsync<TenantContext, TenantContextError> => {
    const fetchTenantFromMongo = () =>
      tenantRepository
        .tenantAuthzContextBySlug(slug)
        .andThen((tenant) => (tenant ? okAsync(tenant) : errAsync(createUnauthorizedError("Tenant is unavailable."))));

    const readWinningTenantOrMongo = () =>
      tenantStore
        .get(slug)
        .orElse(() => okAsync(null))
        .andThen((winner) => (winner ? okAsync(winner satisfies TenantAuthzContext) : fetchTenantFromMongo()));

    const resolveTenant = () =>
      tenantStore
        .get(slug)
        .orElse(() => okAsync(null))
        .andThen((cached) => {
          if (cached) return okAsync(cached satisfies TenantAuthzContext);
          return fetchTenantFromMongo().andThen((tenant) => {
            if (tenant.status !== TENANT_STATUS.ACTIVE) return okAsync(tenant);
            return tenantStore
              .set(slug, tenant)
              .orElse(() => okAsync(true))
              .andThen((written) => (written ? okAsync(tenant) : readWinningTenantOrMongo()));
          });
        });

    return resolveTenant().andThen((tenant) => {
      const fetchMembershipFromMongo = () =>
        membershipRepository
          .findMembershipAuthzContext(tenant.tenantId, userId)
          .andThen((membership) =>
            membership ? okAsync(membership) : errAsync(createUnauthorizedError("Tenant membership required.")),
          );

      const readWinningMembershipOrMongo = () =>
        membershipStore
          .get(tenant.tenantId, userId)
          .orElse(() => okAsync(null))
          .andThen((winner) =>
            winner ? okAsync(winner satisfies MembershipAuthzContext) : fetchMembershipFromMongo(),
          );

      const resolveMembership = () =>
        membershipStore
          .get(tenant.tenantId, userId)
          .orElse(() => okAsync(null))
          .andThen((cached) => {
            if (cached) return okAsync(cached satisfies MembershipAuthzContext);
            return fetchMembershipFromMongo().andThen((membership) => {
              if (membership.status !== MEMBERSHIP_STATUS.ACTIVE) return okAsync(membership);
              return membershipStore
                .set(tenant.tenantId, userId, membership)
                .orElse(() => okAsync(true))
                .andThen((written) => (written ? okAsync(membership) : readWinningMembershipOrMongo()));
            });
          });

      return resolveMembership().andThen((membership) => {
        const isReadOnly = tenant.status !== TENANT_STATUS.ACTIVE && membership.tenantRole === TENANT_ROLE.OWNER;
        if (tenant.status !== "active" && !isReadOnly) {
          return errAsync(createUnauthorizedError("Tenant is unavailable."));
        }
        const tenantRole: Role = isReadOnly ? TENANT_DYNAMIC_ROLE.VIEWER : membership.tenantRole;
        return okAsync({ tenant, membership: { ...membership, tenantRole } });
      });
    });
  };
