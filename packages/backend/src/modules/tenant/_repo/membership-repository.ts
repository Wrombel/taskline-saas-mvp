import type { ResultAsync } from "neverthrow";
import type { Membership } from "@project/shared";
import type { DatabaseError } from "#infrastructure";
import type { ClientSession } from "mongodb";

export type MembershipRepository = {
  createMembership(membership: Membership, session?: ClientSession): ResultAsync<void, DatabaseError>;
};
