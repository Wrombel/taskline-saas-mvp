import { randomUUID } from "node:crypto";
import { MongoClient, ObjectId } from "mongodb";
import type { Collection, Db } from "mongodb";
import { okAsync } from "neverthrow";
import { PLAN } from "@project/shared";
import { beforeAll, afterAll, beforeEach, describe, expect, it } from "vitest";
import type { TenantId, TenantSlug, UserId } from "@project/shared";
import type { MembershipRedis } from "../_persistence/membership.redis.js";
import type { TenantRedis } from "../_persistence/tenant.redis.js";
import type { MembershipDb } from "../_persistence/membership.db.js";
import type { TenantDb } from "../_persistence/tenant.db.js";
import { createMembershipRepository } from "../_repo/mongo-membership-repository.js";
import { createTenantRepository } from "../_repo/mongo-tenant-repository.js";
import { createTenantContextUseCase } from "./tenantContextUseCase.js";

const uri = process.env.TEST_MONGO_URI;
if (!uri || !/localhost|127\.0\.0\.1/.test(uri)) {
  throw new Error("TEST_MONGO_URI must point to a local test MongoDB");
}

const dbName = `tenant_context_test_${randomUUID()}`;
let client: MongoClient;
let db: Db;
let tenants: Collection<TenantDb>;
let memberships: Collection<MembershipDb>;

beforeAll(async () => {
  client = new MongoClient(uri);
  await client.connect();
  db = client.db(dbName);
  tenants = db.collection<TenantDb>("tenants");
  memberships = db.collection<MembershipDb>("memberships");
}, 120_000);

afterAll(async () => {
  await db?.dropDatabase();
  await client?.close();
});

beforeEach(async () => {
  await Promise.all([tenants.deleteMany({}), memberships.deleteMany({})]);
});

const buildUseCase = () => {
  const tenantCache = new Map<string, TenantRedis>();
  const membershipCache = new Map<string, MembershipRedis>();
  const useCase = createTenantContextUseCase({
    tenantStore: {
      get: (slug) => okAsync(tenantCache.get(slug) ?? null),
      set: (slug, value) => {
        tenantCache.set(slug, value);
        return okAsync(true);
      },
    },
    membershipStore: {
      get: (tenantId, userId) => okAsync(membershipCache.get(`${tenantId}:${userId}`) ?? null),
      set: (tenantId, userId, value) => {
        membershipCache.set(`${tenantId}:${userId}`, value);
        return okAsync(true);
      },
    },
    tenantRepository: createTenantRepository({ tenantsCollection: tenants }),
    membershipRepository: createMembershipRepository({ membershipsCollection: memberships }),
  });
  return { useCase, tenantCache, membershipCache };
};

const insertTenantAndMembership = async (tenantStatus: TenantDb["status"], role: MembershipDb["tenantRole"]) => {
  const tenantId = new ObjectId();
  const userId = new ObjectId();
  const now = new Date();
  await tenants.insertOne({
    _id: tenantId,
    slug: "ada-workspace",
    name: "Ada Workspace",
    version: 1,
    memberCount: 1,
    status: tenantStatus,
    plan: PLAN.FREE,
    createdAt: now,
    updatedAt: now,
  });
  await memberships.insertOne({
    _id: new ObjectId(),
    userId,
    tenantId,
    tenantRole: role,
    version: 1,
    teamAccesses: [],
    status: "active",
    invitedBy: userId,
    createdAt: now,
    acceptedAt: now,
    expiresAt: null,
  });
  return { tenantId: tenantId.toHexString() as TenantId, userId: userId.toHexString() as UserId };
};

describe("tenant context use case with Mongo repositories", () => {
  it("loads active tenant and membership and caches both", async () => {
    const { userId } = await insertTenantAndMembership("active", "TenantMember");
    const { useCase, tenantCache, membershipCache } = buildUseCase();

    const result = await useCase("ada-workspace" as TenantSlug, userId);

    expect(result.isOk()).toBe(true);
    if (result.isErr()) throw result.error;
    expect(result.value.membership.tenantRole).toBe("TenantMember");
    expect(tenantCache.has("ada-workspace")).toBe(true);
    expect(membershipCache.size).toBe(1);
  });

  it("derives TenantViewer for an owner in a non-active tenant", async () => {
    const { userId } = await insertTenantAndMembership("archived", "TenantOwner");
    const { useCase, tenantCache } = buildUseCase();

    const result = await useCase("ada-workspace" as TenantSlug, userId);

    expect(result.isOk()).toBe(true);
    if (result.isErr()) throw result.error;
    expect(result.value.membership.tenantRole).toBe("TenantViewer");
    expect(tenantCache.has("ada-workspace")).toBe(false);
  });

  it("rejects a non-owner in a non-active tenant", async () => {
    const { userId } = await insertTenantAndMembership("suspended", "TenantMember");
    const { useCase } = buildUseCase();

    const result = await useCase("ada-workspace" as TenantSlug, userId);

    expect(result.isErr()).toBe(true);
    if (result.isOk()) throw new Error("Expected inactive tenant access to be rejected");
    expect(result.error).toMatchObject({ _tag: "UnauthorizedError" });
  });

  it("rejects a user who requests a tenant slug without a membership", async () => {
    const { userId, tenantId } = await insertTenantAndMembership("active", "TenantMember");
    await memberships.deleteMany({ tenantId: new ObjectId(tenantId) });
    const { useCase, membershipCache } = buildUseCase();

    const result = await useCase("ada-workspace" as TenantSlug, userId);

    expect(result.isErr()).toBe(true);
    if (result.isOk()) throw new Error("Expected missing membership to be rejected");
    expect(result.error).toMatchObject({ _tag: "UnauthorizedError" });
    expect(membershipCache.size).toBe(0);
  });
});
