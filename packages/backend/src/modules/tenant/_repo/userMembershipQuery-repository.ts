import type { ResultAsync } from "neverthrow";
import type { DatabaseError, MappingError } from "#infrastructure";
import type { GetTenantMembers, TenantId } from "@project/shared";

export type UserMembershipQueryRepository = {
  findByTenantId(tenantId: TenantId): ResultAsync<GetTenantMembers, DatabaseError | MappingError>;
};
