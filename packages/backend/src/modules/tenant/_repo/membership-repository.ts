import type { ResultAsync } from "neverthrow";
import type { Membership, TenantId, UserId } from "@project/shared";
import type { DatabaseError, MappingError } from "#infrastructure";
import type { ClientSession } from "mongodb";
import type { MembershipAuthzContext } from "../authorization/membershipAuthzContext.js";

export type MembershipRepository = {
  createMembership(membership: Membership, session?: ClientSession): ResultAsync<void, DatabaseError>;
  findMembershipAuthzContext(
    tenantId: TenantId,
    userId: UserId,
  ): ResultAsync<MembershipAuthzContext | null, DatabaseError | MappingError>;
};
