import { errAsync, okAsync } from "neverthrow";
import type { ResultAsync } from "neverthrow";
import type { CreateTenantRequest, Membership, Tenant, UserId } from "@project/shared";
import { MEMBERSHIP_STATUS, TENANT_ROLE } from "@project/shared";
import type { DatabaseError, RunTransaction } from "#infrastructure";
import type { UserRepository } from "../../identity/_repo/user-repository.js";
import type { TenantFactory } from "../_domain/tenant/tenant.js";
import { createTenantLimitReachedError, createTenantSlugAlreadyExistsError } from "../_domain/tenant/tenant.errors.js";
import type { TenantLimitReachedError, TenantSlugAlreadyExistsError } from "../_domain/tenant/tenant.errors.js";
import type { MembershipFactory } from "../_domain/membership/membership.js";
import type { MembershipStore } from "../_infra/redis/MembershipStore.js";
import type { TenantStore } from "../_infra/redis/TenantStore.js";
import type { MembershipRepository } from "../_repo/membership-repository.js";
import type { TenantRepository } from "../_repo/tenant-repository.js";
import type { MembershipAlreadyExistsError } from "../_domain/membership/membership.errors.js";
import { logger } from "#logging";

type TenantLimits = { unverified: number; active: number };

type Dependencies = {
  existsBySlug: TenantRepository["existsBySlug"];
  reserveOwnedTenantSlot: UserRepository["reserveOwnedTenantSlot"];
  createTenant: TenantRepository["createTenant"];
  createMembership: MembershipRepository["createMembership"];
  setTenantCache: TenantStore["set"];
  setMembershipCache: MembershipStore["set"];
  prepareTenant: TenantFactory["prepareTenant"];
  prepareMembership: MembershipFactory["prepareMembership"];
  runTransaction: RunTransaction;
  tenantLimit: TenantLimits;
};

type HandlerErrors =
  | DatabaseError
  | MembershipAlreadyExistsError
  | TenantSlugAlreadyExistsError
  | TenantLimitReachedError;

export type AddTenantHandler = (userId: UserId, request: CreateTenantRequest) => ResultAsync<void, HandlerErrors>;

const toTenantCache = (tenant: Tenant) => ({
  tenantId: tenant.id,
  status: tenant.status,
  plan: tenant.plan,
  version: tenant.version,
  slug: tenant.slug,
  name: tenant.name,
});

const toMembershipCache = (membership: Membership) => ({
  id: membership.id,
  userId: membership.userId,
  tenantId: membership.tenantId,
  tenantRole: membership.tenantRole,
  version: membership.version,
  teamAccesses: membership.teamAccesses,
  status: membership.status,
});

export const createAddTenantHandler =
  ({
    existsBySlug,
    reserveOwnedTenantSlot,
    createTenant,
    createMembership,
    setTenantCache,
    setMembershipCache,
    prepareTenant,
    prepareMembership,
    runTransaction,
    tenantLimit,
  }: Dependencies): AddTenantHandler =>
  (userId, request) =>
    existsBySlug(request.slug).andThen((slugExists) => {
      if (slugExists) return errAsync(createTenantSlugAlreadyExistsError(request.slug));

      return runTransaction((session) =>
        reserveOwnedTenantSlot(userId, tenantLimit, session).andThen((reserved) => {
          if (!reserved) return errAsync(createTenantLimitReachedError(userId, tenantLimit.active));

          const tenant = prepareTenant(request);
          const preparedMembership = prepareMembership({
            userId,
            tenantId: tenant.id,
            tenantRole: TENANT_ROLE.OWNER,
            teamAccesses: [],
            invitedBy: userId,
          });
          const membership: Membership = {
            ...preparedMembership,
            status: MEMBERSHIP_STATUS.ACTIVE,
            acceptedAt: preparedMembership.createdAt,
          };

          return createTenant(tenant, session)
            .andThen(() => createMembership(membership, session))
            .map(() => ({ tenant, membership }));
        }),
      ).andThen(({ tenant, membership }) =>
        setTenantCache(tenant.slug, toTenantCache(tenant))
          .orElse((error) => {
            logger.warn({ err: error, tenantId: tenant.id }, "Failed to write tenant cache; continuing");
            return okAsync(undefined);
          })
          .andThen(() =>
            setMembershipCache(membership.tenantId, membership.userId, toMembershipCache(membership)).orElse(
              (error) => {
                logger.warn(
                  { err: error, membershipId: membership.id },
                  "Failed to write membership cache; continuing",
                );
                return okAsync(undefined);
              },
            ),
          )
          .map(() => undefined),
      );
    });
