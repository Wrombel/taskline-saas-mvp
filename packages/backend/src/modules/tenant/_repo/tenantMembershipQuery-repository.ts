import type { ResultAsync } from "neverthrow";
import type { MappingError, DatabaseError } from "#infrastructure";
import type { UserId, GetUserMemberships, TenantSlug } from "@project/shared";
import type { TenantContext } from "../authorization/tenantContextUseCase.js";

export type TenantMembershipQueryRepository = {
  findByUserId(userId: UserId): ResultAsync<GetUserMemberships, DatabaseError | MappingError>;
  findTenantContext(slug: TenantSlug, userId: UserId): ResultAsync<TenantContext | null, DatabaseError | MappingError>;
};
