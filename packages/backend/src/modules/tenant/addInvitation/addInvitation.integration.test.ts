import { randomUUID } from "node:crypto";
import { MongoClient, ObjectId } from "mongodb";
import type { Collection, Db } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MEMBERSHIP_STATUS, PLAN, TENANT_ROLE } from "@project/shared";
import type { MembershipId, TenantId, UserId } from "@project/shared";
import type { UserDb } from "../../identity/_persistence/user.db.js";
import { createUserRepository } from "../../identity/_repo/mongo-user-repository.js";
import { createMembershipFactory } from "../_domain/membership/membership.js";
import { makeEnsureTenantIndexes } from "../_infra/mongo/tenant-indexes.js";
import type { MembershipDb } from "../_persistence/membership.db.js";
import type { TenantDb } from "../_persistence/tenant.db.js";
import { createMembershipRepository } from "../_repo/mongo-membership-repository.js";
import { createAddInvitationHandler } from "./handler.js";

const uri = process.env.TEST_MONGO_URI;
if (!uri || !/localhost|127\.0\.0\.1/.test(uri)) throw new Error("TEST_MONGO_URI must point to a local test MongoDB");
const dbName = `add_invitation_test_${randomUUID()}`;
let client: MongoClient;
let db: Db;
let users: Collection<UserDb>;
let tenants: Collection<TenantDb>;
let memberships: Collection<MembershipDb>;

beforeAll(async () => {
  client = new MongoClient(uri); await client.connect(); db = client.db(dbName);
  users = db.collection("users"); tenants = db.collection("tenants"); memberships = db.collection("memberships");
  await makeEnsureTenantIndexes(tenants, memberships)();
}, 120_000);
afterAll(async () => { await db?.dropDatabase(); await client?.close(); });
beforeEach(async () => { await Promise.all([users.deleteMany({}), tenants.deleteMany({}), memberships.deleteMany({})]); });

const insertUser = async (email: string) => {
  const _id = new ObjectId(); const now = new Date();
  await users.insertOne({ _id, email, fullName: { firstName: "Ada", lastName: "Lovelace" }, ownedTenantCount: 0,
    hashedPassword: "hash", sessionVersion: 1, status: "active", passwordTokenHash: null, passwordTokenExpiresAt: null,
    profileTokenHash: null, createdAt: now, updatedAt: now });
  return _id.toHexString() as UserId;
};

const build = (tenantId: TenantId, inviterId: UserId) => {
  const usersRepo = createUserRepository({ usersCollection: users });
  const repo = createMembershipRepository({ membershipsCollection: memberships });
  const factory = createMembershipFactory(() => new ObjectId().toHexString() as MembershipId);
  const agenda = { schedule: async () => ({}) } as never;
  const handler = createAddInvitationHandler({ findByEmail: usersRepo.findByEmail, countTenantMembers: repo.countTenantMembers,
    createMembership: repo.createMembership, prepareMembership: factory.prepareMembership, agenda });
  return (email: string) => handler({ tenantId, slug: "ada-workspace" as never, name: "Ada", status: "active", plan: PLAN.FREE, version: 1 }, inviterId, { email });
};

const setupTenant = async () => {
  const tenantId = new ObjectId(); const inviterId = await insertUser("owner@example.com"); const now = new Date();
  await tenants.insertOne({ _id: tenantId, slug: "ada-workspace", name: "Ada", version: 1, memberCount: 1, status: "active", plan: PLAN.FREE, createdAt: now, updatedAt: now });
  await memberships.insertOne({ _id: new ObjectId(), userId: new ObjectId(inviterId), tenantId, tenantRole: TENANT_ROLE.OWNER, version: 1, teamAccesses: [], status: MEMBERSHIP_STATUS.ACTIVE, invitedBy: new ObjectId(inviterId), createdAt: now, acceptedAt: now, expiresAt: null });
  return { tenantId: tenantId.toHexString() as TenantId, inviterId };
};

describe("add invitation with MongoDB", () => {
  it("rejects a duplicate invitation for the same tenant and user", async () => {
    const { tenantId, inviterId } = await setupTenant();
    await insertUser("member@example.com");
    const addInvitation = build(tenantId, inviterId);
    expect((await addInvitation("member@example.com")).isOk()).toBe(true);
    expect((await addInvitation("member@example.com")).isErr()).toBe(true);
  });

  it.each([MEMBERSHIP_STATUS.ACTIVE, MEMBERSHIP_STATUS.SUSPENDED] as const)(
    "rejects an invitation when the user already has a %s membership",
    async (status) => {
      const { tenantId, inviterId } = await setupTenant();
      const memberId = await insertUser("member@example.com");
      const now = new Date();
      await memberships.insertOne({ _id: new ObjectId(), userId: new ObjectId(memberId), tenantId: new ObjectId(tenantId), tenantRole: TENANT_ROLE.MEMBER, version: 1, teamAccesses: [], status, invitedBy: new ObjectId(inviterId), createdAt: now, acceptedAt: status === MEMBERSHIP_STATUS.ACTIVE ? now : null, expiresAt: null });

      const result = await build(tenantId, inviterId)("member@example.com");

      expect(result.isErr()).toBe(true);
      if (result.isErr()) expect(result.error._tag).toBe("MembershipAlreadyExistsError");
    },
  );

  it("rejects an invitation when the inviter tries to invite themself", async () => {
    const { tenantId, inviterId } = await setupTenant();

    const result = await build(tenantId, inviterId)("owner@example.com");

    expect(result.isErr()).toBe(true);
    if (result.isErr()) expect(result.error._tag).toBe("MembershipAlreadyExistsError");
  });

  it("rejects an invitation when the plan member limit is reached", async () => {
    const { tenantId, inviterId } = await setupTenant();
    const inviteeIds = await Promise.all([insertUser("one@example.com"), insertUser("two@example.com"), insertUser("three@example.com")]);
    await memberships.insertMany(inviteeIds.map((id) => ({ _id: new ObjectId(), userId: new ObjectId(id), tenantId: new ObjectId(tenantId), tenantRole: TENANT_ROLE.MEMBER, version: 1, teamAccesses: [], status: "invited" as const, invitedBy: new ObjectId(inviterId), createdAt: new Date(), acceptedAt: null, expiresAt: new Date(Date.now() + 1000) })));
    const result = await build(tenantId, inviterId)("one@example.com");
    expect(result.isErr()).toBe(true);
    if (result.isErr()) expect(result.error._tag).toBe("TenantMemberLimitReachedError");
  });
});
