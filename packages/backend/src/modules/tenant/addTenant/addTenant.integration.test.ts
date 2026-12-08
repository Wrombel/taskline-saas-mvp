import { randomUUID } from "node:crypto";
import { MongoClient, ObjectId } from "mongodb";
import type { Collection, Db } from "mongodb";
import { errAsync, okAsync } from "neverthrow";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { TenantId, MembershipId, UserId } from "@project/shared";
import { CreateTenantRequestSchema } from "@project/shared";
import { createDatabaseError, makeRunTransaction } from "#infrastructure";
import type { UserDb } from "../../identity/_persistence/user.db.js";
import { createUserRepository } from "../../identity/_repo/mongo-user-repository.js";
import { createMembershipFactory } from "../_domain/membership/membership.js";
import { OWNED_TENANT_LIMITS } from "../_domain/tenant/tenant-limits.js";
import { createTenantFactory } from "../_domain/tenant/tenant.js";
import { makeEnsureTenantIndexes } from "../_infra/mongo/tenant-indexes.js";
import type { MembershipStore } from "../_infra/redis/MembershipStore.js";
import type { TenantStore } from "../_infra/redis/TenantStore.js";
import type { MembershipDb } from "../_persistence/membership.db.js";
import type { TenantDb } from "../_persistence/tenant.db.js";
import { createMembershipRepository } from "../_repo/mongo-membership-repository.js";
import { createTenantRepository } from "../_repo/mongo-tenant-repository.js";
import type { MembershipRepository } from "../_repo/membership-repository.js";
import { createAddTenantHandler } from "./handler.js";

const uri = process.env.TEST_MONGO_URI;

if (!uri || !/localhost|127\.0\.0\.1/.test(uri)) {
  throw new Error("TEST_MONGO_URI must point to a local test MongoDB");
}

const dbName = `add_tenant_test_${randomUUID()}`;
let client: MongoClient;
let db: Db;
let usersCollection: Collection<UserDb>;
let tenantsCollection: Collection<TenantDb>;
let membershipsCollection: Collection<MembershipDb>;

beforeAll(async () => {
  client = new MongoClient(uri);
  await client.connect();
  db = client.db(dbName);
  usersCollection = db.collection<UserDb>("users");
  tenantsCollection = db.collection<TenantDb>("tenants");
  membershipsCollection = db.collection<MembershipDb>("memberships");
  await makeEnsureTenantIndexes(tenantsCollection, membershipsCollection)();
}, 120_000);

afterAll(async () => {
  await db?.dropDatabase();
  await client?.close();
});

beforeEach(async () => {
  await Promise.all([usersCollection.deleteMany({}), tenantsCollection.deleteMany({}), membershipsCollection.deleteMany({})]);
});

const insertUser = async (overrides: Partial<UserDb> = {}) => {
  const userId = new ObjectId();
  const now = new Date();
  await usersCollection.insertOne({
    _id: userId,
    email: "ada@example.com",
    fullName: { firstName: "Ada", lastName: "Lovelace" },
    ownedTenantCount: 0,
    hashedPassword: "stored-hash",
    sessionVersion: 1,
    status: "active",
    passwordTokenHash: null,
    passwordTokenExpiresAt: null,
    profileTokenHash: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  });
  return userId.toHexString() as UserId;
};

const request = (slug: string) => CreateTenantRequestSchema.parse({ slug, name: "Ada's workspace" });

const buildHandler = (
  membershipRepository?: MembershipRepository,
  tenantLimit: { unverified: number; active: number } = OWNED_TENANT_LIMITS,
) => {
  const tenantStore = { set: vi.fn(() => okAsync(undefined)) } as unknown as TenantStore;
  const membershipStore = { set: vi.fn(() => okAsync(undefined)) } as unknown as MembershipStore;
  const userRepository = createUserRepository({ usersCollection });
  const tenantRepository = createTenantRepository({ tenantsCollection });
  const actualMembershipRepository =
    membershipRepository ?? createMembershipRepository({ membershipsCollection });
  const tenantFactory = createTenantFactory(() => new ObjectId().toHexString() as TenantId);
  const membershipFactory = createMembershipFactory(() => new ObjectId().toHexString() as MembershipId);

  const handler = createAddTenantHandler({
    existsBySlug: tenantRepository.existsBySlug,
    reserveOwnedTenantSlot: userRepository.reserveOwnedTenantSlot,
    createTenant: tenantRepository.createTenant,
    createMembership: actualMembershipRepository.createMembership,
    setTenantCache: tenantStore.set,
    setMembershipCache: membershipStore.set,
    prepareTenant: tenantFactory.prepareTenant,
    prepareMembership: membershipFactory.prepareMembership,
    runTransaction: makeRunTransaction(client),
    tenantLimit,
  });

  return { handler, tenantStore, membershipStore };
};

describe("add tenant flow with a real MongoDB", () => {
  it("creates the tenant and active owner membership, increments the user limit, and caches both", async () => {
    const userId = await insertUser();
    const { handler, tenantStore, membershipStore } = buildHandler();

    const result = await handler(userId, request("ada-workspace"));

    expect(result.isOk()).toBe(true);
    expect(await usersCollection.findOne({ _id: new ObjectId(userId) })).toMatchObject({ ownedTenantCount: 1 });
    const tenant = await tenantsCollection.findOne({ slug: "ada-workspace" });
    expect(tenant).not.toBeNull();
    if (!tenant) throw new Error("Expected the tenant to be persisted");
    expect(tenant).toMatchObject({ name: "Ada's workspace", memberCount: 1, status: "active" });
    const membership = await membershipsCollection.findOne({ tenantId: tenant._id });
    expect(membership).toMatchObject({
      userId: new ObjectId(userId),
      tenantRole: "TenantOwner",
      status: "active",
      invitedBy: new ObjectId(userId),
      acceptedAt: expect.any(Date),
    });
    expect(tenantStore.set).toHaveBeenCalledOnce();
    expect(membershipStore.set).toHaveBeenCalledOnce();
  });

  it("rejects an existing slug before creating records", async () => {
    const userId = await insertUser();
    const { handler, tenantStore, membershipStore } = buildHandler();
    await handler(userId, request("ada-workspace"));

    const result = await handler(userId, request("ada-workspace"));

    expect(result._unsafeUnwrapErr()).toMatchObject({ _tag: "TenantSlugAlreadyExistsError" });
    expect(await tenantsCollection.countDocuments({ slug: "ada-workspace" })).toBe(1);
    expect(await usersCollection.findOne({ _id: new ObjectId(userId) })).toMatchObject({ ownedTenantCount: 1 });
    expect(tenantStore.set).toHaveBeenCalledOnce();
    expect(membershipStore.set).toHaveBeenCalledOnce();
  });

  it("allows only one concurrent request with the same tenant data when the limit is one", async () => {
    const userId = await insertUser();
    const tenantLimit = { unverified: 1, active: 1 } as const;
    const first = buildHandler(undefined, tenantLimit).handler;
    const second = buildHandler(undefined, tenantLimit).handler;

    const results = await Promise.all([
      first(userId, request("ada-workspace")),
      second(userId, request("ada-workspace")),
    ]);

    expect(results.filter((result) => result.isOk())).toHaveLength(1);
    expect(results.filter((result) => result.isErr())).toHaveLength(1);
    expect(results.find((result) => result.isErr())?._unsafeUnwrapErr()).toMatchObject({
      _tag: "TenantLimitReachedError",
    });
    expect(await tenantsCollection.countDocuments({})).toBe(1);
    expect(await membershipsCollection.countDocuments({})).toBe(1);
    expect(await usersCollection.findOne({ _id: new ObjectId(userId) })).toMatchObject({ ownedTenantCount: 1 });
  });

  it("allows only one of two concurrent tenants with different data when the limit is one", async () => {
    const userId = await insertUser();
    const tenantLimit = { unverified: 1, active: 1 } as const;
    const first = buildHandler(undefined, tenantLimit).handler;
    const second = buildHandler(undefined, tenantLimit).handler;

    const results = await Promise.all([
      first(userId, request("ada-workspace")),
      second(userId, request("lovelace-workspace")),
    ]);

    expect(results.filter((result) => result.isOk())).toHaveLength(1);
    expect(results.filter((result) => result.isErr())).toHaveLength(1);
    expect(results.find((result) => result.isErr())?._unsafeUnwrapErr()).toMatchObject({
      _tag: "TenantLimitReachedError",
    });
    expect(await tenantsCollection.countDocuments({})).toBe(1);
    expect(await membershipsCollection.countDocuments({})).toBe(1);
    expect(await usersCollection.findOne({ _id: new ObjectId(userId) })).toMatchObject({ ownedTenantCount: 1 });
  });

  it("rolls back the tenant and limit reservation when membership creation fails", async () => {
    const userId = await insertUser();
    const failingMembershipRepository = {
      createMembership: () => errAsync(createDatabaseError(new Error("membership insert failed"))),
    } as unknown as MembershipRepository;
    const { handler, tenantStore, membershipStore } = buildHandler(failingMembershipRepository);

    const result = await handler(userId, request("ada-workspace"));

    expect(result._unsafeUnwrapErr()).toMatchObject({ _tag: "DatabaseError" });
    expect(await tenantsCollection.countDocuments({})).toBe(0);
    expect(await membershipsCollection.countDocuments({})).toBe(0);
    expect(await usersCollection.findOne({ _id: new ObjectId(userId) })).toMatchObject({ ownedTenantCount: 0 });
    expect(tenantStore.set).not.toHaveBeenCalled();
    expect(membershipStore.set).not.toHaveBeenCalled();
  });
});
