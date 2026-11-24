import type { ResultAsync } from "neverthrow";
import type { MappingError, DatabaseError } from "#infrastructure";
import type { UserId, GetUserMemberships } from "@project/shared";

export type TenantMembershipQueryRepository = {
  findByUserId(userId: UserId): ResultAsync<GetUserMemberships, DatabaseError | MappingError>;
};
