import { ObjectId } from "mongodb";
import type { Collection } from "mongodb";
import { Result, ResultAsync } from "neverthrow";
import { createDatabaseError, createMappingError } from "#infrastructure";
import { GetUserMembershipsSchema } from "@project/shared";
import { TenantId, MembershipId, UserId, TeamId } from "@project/shared";
import type { TenantSlug } from "@project/shared";
import type { MembershipDb } from "../_persistence/membership.db.js";
import type { TenantDb } from "../_persistence/tenant.db.js";
import type { TenantMembershipQueryRepository } from "./tenantMembershipQuery-repository.js";
import { TenantAuthzContextSchema } from "../authorization/tenantAuthzContext.js";
import { MembershipAuthzContextSchema } from "../authorization/membershipAuthzContext.js";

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
  findTenantContext: (slug: TenantSlug, userId: UserId) =>
    ResultAsync.fromPromise(
      tenantsCollection.aggregate([
        { $match: { slug } },
        { $limit: 1 },
        { $lookup: { from: membershipsCollection.collectionName, let: { tenantId: "$_id" }, pipeline: [
          { $match: { $expr: { $and: [{ $eq: ["$tenantId", "$$tenantId"] }, { $eq: ["$userId", new ObjectId(userId)] }] } } },
          { $limit: 1 },
        ], as: "membership" } },
        { $unwind: { path: "$membership", preserveNullAndEmptyArrays: true } },
      ]).toArray(),
      createDatabaseError,
    ).andThen((documents) => Result.fromThrowable(() => {
      const tenantDocument = documents[0];
      if (!tenantDocument?.membership) return null;
      const membershipDocument = tenantDocument.membership;
      return {
        tenant: TenantAuthzContextSchema.parse({ tenantId: TenantId(tenantDocument._id.toString()), status: tenantDocument.status, plan: tenantDocument.plan, version: tenantDocument.version, slug: tenantDocument.slug, name: tenantDocument.name }),
        membership: MembershipAuthzContextSchema.parse({
          id: MembershipId(membershipDocument._id.toString()), userId: UserId(membershipDocument.userId.toString()),
          tenantId: TenantId(membershipDocument.tenantId.toString()), tenantRole: membershipDocument.tenantRole,
          teamAccesses: membershipDocument.teamAccesses.map(({ teamId, teamRole }: { teamId: ObjectId; teamRole: string }) => ({ teamId: TeamId(teamId.toString()), teamRole })), status: membershipDocument.status,
        }),
      };
    }, (error) => createMappingError("TenantContext", slug, error))()),
});
