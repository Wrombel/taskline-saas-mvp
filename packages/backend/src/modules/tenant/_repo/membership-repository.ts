import type { ResultAsync } from "neverthrow";
import type { Membership, MembershipId, TenantId, UserId } from "@project/shared";
import type { MembershipAlreadyExistsError } from "../_domain/membership/membership.errors.js";
import type { DatabaseError, MappingError } from "#infrastructure";
import type { ClientSession } from "mongodb";
import type { MembershipAuthzContext } from "../authorization/membershipAuthzContext.js";

export type MembershipRepository = {
  createMembership(membership: Membership, session?: ClientSession): ResultAsync<void, DatabaseError | MembershipAlreadyExistsError>;
  findMembershipAuthzContext(
    tenantId: TenantId,
    userId: UserId,
  ): ResultAsync<MembershipAuthzContext | null, DatabaseError | MappingError>;
  countTenantMembers(tenantId: TenantId): ResultAsync<number, DatabaseError>;
  expireInvitation(membershipId: MembershipId, now: Date): ResultAsync<void, DatabaseError>;
};
