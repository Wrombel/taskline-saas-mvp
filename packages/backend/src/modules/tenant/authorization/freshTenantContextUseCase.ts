import { errAsync, okAsync } from "neverthrow";
import type { ResultAsync } from "neverthrow";
import { createUnauthorizedError } from "@project/shared";
import type { TenantSlug, UserId } from "@project/shared";
import type { DatabaseError, MappingError } from "#infrastructure";
import type { TenantMembershipQueryRepository } from "../_repo/tenantMembershipQuery-repository.js";
import type { TenantContext } from "./tenantContextUseCase.js";
import type { Role } from "./role-permissions.js";

type ContextError = DatabaseError | MappingError | ReturnType<typeof createUnauthorizedError>;
type Dependencies = Pick<TenantMembershipQueryRepository, "findTenantContext">;

export const createFreshTenantContextUseCase = ({ findTenantContext }: Dependencies) =>
  (slug: TenantSlug, userId: UserId): ResultAsync<TenantContext, ContextError> =>
    findTenantContext(slug, userId).andThen((context) => {
      if (!context) return errAsync(createUnauthorizedError("Tenant membership required."));
      const { tenant, membership } = context;
      const isReadOnly = tenant.status !== "active" && membership.tenantRole === "TenantOwner";
      if (tenant.status !== "active" && !isReadOnly) {
        return errAsync(createUnauthorizedError("Tenant is unavailable."));
      }
      const tenantRole: Role = isReadOnly ? "TenantViewer" : membership.tenantRole;
      return okAsync({ tenant, membership: { ...membership, tenantRole } });
    });
