import { ObjectId } from "mongodb";
import type { Collection } from "mongodb";
import { Result, ResultAsync } from "neverthrow";
import { createDatabaseError, createMappingError } from "#infrastructure";
import { GetTenantMembersSchema } from "@project/shared";
import type { TenantId } from "@project/shared";
import type { MembershipDb } from "../_persistence/membership.db.js";
import type { UserDb } from "../../identity/_persistence/user.db.js";
import type { UserMembershipQueryRepository } from "./userMembershipQuery-repository.js";

type Dependencies = {
  membershipsCollection: Collection<MembershipDb>;
  usersCollection: Collection<UserDb>;
};

export const createUserMembershipQueryRepository = ({
  membershipsCollection,
  usersCollection,
}: Dependencies): UserMembershipQueryRepository => ({
  findByTenantId: (tenantId: TenantId) =>
    ResultAsync.fromPromise(
      membershipsCollection
        .aggregate([
          { $match: { tenantId: new ObjectId(tenantId) } },
          {
            $lookup: {
              from: usersCollection.collectionName,
              localField: "userId",
              foreignField: "_id",
              as: "user",
            },
          },
          { $unwind: "$user" },
          {
            $project: {
              _id: 0,
              membershipId: { $toString: "$_id" },
              userId: { $toString: "$user._id" },
              email: "$user.email",
              firstName: "$user.fullName.firstName",
              lastName: "$user.fullName.lastName",
              tenantRole: 1,
              membershipStatus: "$status",
            },
          },
        ])
        .toArray(),
      createDatabaseError,
    ).andThen((documents) =>
      Result.fromThrowable(
        () => GetTenantMembersSchema.parse(documents),
        (error) => createMappingError("TenantMembers", tenantId, error),
      )(),
    ),
});
