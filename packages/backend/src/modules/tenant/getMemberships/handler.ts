import type { ResultAsync } from "neverthrow";
import type { GetUserMemberships, UserId } from "@project/shared";
import type { DatabaseError, MappingError } from "#infrastructure";
import type { TenantMembershipQueryRepository } from "../_repo/tenantMembershipQuery-repository.js";

type Dependencies = {
  findByUserId: TenantMembershipQueryRepository["findByUserId"];
};

export type GetUserMembershipsHandler = (
  userId: UserId,
) => ResultAsync<GetUserMemberships, DatabaseError | MappingError>;

export const createGetUserMembershipsHandler = ({ findByUserId }: Dependencies): GetUserMembershipsHandler =>
  (userId) => findByUserId(userId);
