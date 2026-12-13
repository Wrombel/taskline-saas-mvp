import { MongoServerError } from "mongodb";
import type { Collection } from "mongodb";
import type { ClientSession } from "mongodb";
import { ObjectId } from "mongodb";
import { Result, ResultAsync } from "neverthrow";
import { MEMBERSHIP_STATUS, MembershipId, TeamId, TenantId, UserId } from "@project/shared";
import { createDatabaseError, createMappingError } from "#infrastructure";
import { MembershipMapper } from "../_persistence/membership.mapper.js";
import type { MembershipDb } from "../_persistence/membership.db.js";
import type { Membership } from "@project/shared";
import type { MembershipRepository } from "./membership-repository.js";
import { MembershipAuthzContextSchema } from "../authorization/membershipAuthzContext.js";
import { createMembershipAlreadyExistsError } from "../_domain/membership/membership.errors.js";

type Dependencies = {
  membershipsCollection: Collection<MembershipDb>;
};

export const createMembershipRepository = ({ membershipsCollection }: Dependencies): MembershipRepository => ({
  expireInvitation: (membershipId, now) =>
    ResultAsync.fromPromise(
      membershipsCollection.updateOne(
        { _id: new ObjectId(membershipId), status: MEMBERSHIP_STATUS.INVITED, expiresAt: { $lte: now } },
        { $set: { status: MEMBERSHIP_STATUS.EXPIRED } },
      ),
      createDatabaseError,
    ).map(() => undefined),
  countTenantMembers: (tenantId) =>
    ResultAsync.fromPromise(
      membershipsCollection.countDocuments({
        tenantId: new ObjectId(tenantId),
        status: { $in: [MEMBERSHIP_STATUS.ACTIVE, MEMBERSHIP_STATUS.SUSPENDED, MEMBERSHIP_STATUS.INVITED] },
      }),
      createDatabaseError,
    ),
  findMembershipAuthzContext: (tenantId, userId) =>
    ResultAsync.fromPromise(
      membershipsCollection.findOne({ tenantId: new ObjectId(tenantId), userId: new ObjectId(userId) }),
      createDatabaseError,
    ).andThen((membershipDb) => {
      if (!membershipDb) return ResultAsync.fromSafePromise(Promise.resolve(null));

      return Result.fromThrowable(
        () =>
          MembershipAuthzContextSchema.parse({
            id: MembershipId(membershipDb._id.toString()),
            userId: UserId(membershipDb.userId.toString()),
            tenantId: TenantId(membershipDb.tenantId.toString()),
            tenantRole: membershipDb.tenantRole,
            version: membershipDb.version,
            teamAccesses: membershipDb.teamAccesses.map(({ teamId, teamRole }) => ({
              teamId: TeamId(teamId.toString()),
              teamRole,
            })),
            status: membershipDb.status,
          }),
        (error) => createMappingError("MembershipAuthzContext", membershipDb._id.toString(), error),
      )();
    }),
  createMembership: (membership: Membership, session?: ClientSession) => {
    const membershipDb: MembershipDb = MembershipMapper.toDocument(membership);

    return ResultAsync.fromPromise(
      membershipsCollection.insertOne(membershipDb, session ? { session } : undefined),
      (error: unknown) =>
        error instanceof MongoServerError && error.code === 11000
          ? createMembershipAlreadyExistsError(membership.userId, membership.tenantId)
          : createDatabaseError(error),
    ).map(
      () => undefined,
    );
  },
});
