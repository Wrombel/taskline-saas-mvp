import { ObjectId } from "mongodb";
import type { Collection } from "mongodb";
import { Result, ResultAsync } from "neverthrow";
import { createDatabaseError, createMappingError } from "#infrastructure";
import { GetUserMembershipsSchema } from "@project/shared";
import type { UserId } from "@project/shared";
import type { MembershipDb } from "../_persistence/membership.db.js";
import type { TenantDb } from "../_persistence/tenant.db.js";
import type { TenantMembershipQueryRepository } from "./tenantMembershipQuery-repository.js";

type Dependencies = {
  membershipsCollection: Collection<MembershipDb>;
  tenantsCollection: Collection<TenantDb>;
};

export const createTenantMembershipQueryRepository = ({
  membershipsCollection,
  tenantsCollection,
}: Dependencies): TenantMembershipQueryRepository => ({
  findByUserId: (userId: UserId) =>
    ResultAsync.fromPromise(
      membershipsCollection
        .aggregate([
          { $match: { userId: new ObjectId(userId) } },
          {
            $lookup: {
              from: tenantsCollection.collectionName,
              localField: "tenantId",
              foreignField: "_id",
              as: "tenant",
            },
          },
          { $unwind: "$tenant" },
          {
            $project: {
              _id: 0,
              membershipId: { $toString: "$_id" },
              tenantId: { $toString: "$tenantId" },
              tenantRole: 1,
              tenantSlug: "$tenant.slug",
              tenantName: "$tenant.name",
              membershipStatus: "$status",
              invitationExpiresAt: "$expiresAt",
            },
          },
        ])
        .toArray(),
      createDatabaseError,
    ).andThen((documents) =>
      Result.fromThrowable(
        () => GetUserMembershipsSchema.parse(documents),
        (error) => createMappingError("UserMemberships", userId, error),
      )(),
    ),
});
