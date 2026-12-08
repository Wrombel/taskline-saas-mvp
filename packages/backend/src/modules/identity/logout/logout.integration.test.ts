import { createHash, randomBytes, randomUUID } from "node:crypto";
import { MongoClient, ObjectId } from "mongodb";
import type { Collection, Db } from "mongodb";
import { errAsync, okAsync } from "neverthrow";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { RawSessionToken } from "#infrastructure";
import type { HashSessionToken } from "@project/shared";
import type { SessionStore } from "../_infra/redis/SessionStore.js";
import type { SessionDb } from "../_persistence/session.db.js";
import { createSessionRepository } from "../_repo/mongo-session-repository.js";
import { createLogoutHandler } from "./handler.js";

const uri = process.env.TEST_MONGO_URI;

if (!uri || !/localhost|127\.0\.0\.1/.test(uri)) {
  throw new Error("TEST_MONGO_URI must point to a local test MongoDB");
}

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const randomHex = () => randomBytes(32).toString("hex");
const dbName = `logout_test_${randomUUID()}`;
let client: MongoClient;
let db: Db;
let sessionsCollection: Collection<SessionDb>;

beforeAll(async () => {
  client = new MongoClient(uri);
  await client.connect();
  db = client.db(dbName);
  sessionsCollection = db.collection<SessionDb>("sessions");
}, 120_000);

afterAll(async () => {
  await db?.dropDatabase();
  await client?.close();
});

beforeEach(async () => {
  await sessionsCollection.deleteMany({});
});

const buildHandler = (set: SessionStore["set"] = vi.fn(() => okAsync("revoked" as const))) =>
  createLogoutHandler({
    hashToken: (token) => sha256(token) as HashSessionToken,
    sessionRepository: createSessionRepository({ sessionCollection: sessionsCollection }),
    sessionStore: { set } as unknown as SessionStore,
  });

const insertSession = async (sessionHash: string) => {
  const now = new Date();
  await sessionsCollection.insertOne({
    _id: new ObjectId(),
    userId: new ObjectId(),
    sessionHash,
    rawUserAgent: "Integration Test Browser",
    deviceInfo: "Chrome on Linux",
    status: "active",
    createdAt: now,
    expiresAt: new Date(now.getTime() + 60_000),
    version: 1,
    maxExpiresAt: new Date(now.getTime() + 3_600_000),
  });
};

describe("logout flow with a real MongoDB", () => {
  it("revokes the matching session and writes the revoked state to cache", async () => {
    const rawToken = RawSessionToken(randomHex());
    const sessionHash = sha256(rawToken);
    const otherSessionHash = sha256(randomHex());
    await insertSession(sessionHash);
    await insertSession(otherSessionHash);
    const set = vi.fn(() => okAsync("revoked" as const));
    const handler = buildHandler(set);

    const result = await handler(rawToken);

    expect(result.isOk()).toBe(true);
    expect(await sessionsCollection.countDocuments({})).toBe(2);
    expect((await sessionsCollection.findOne({ sessionHash }))?.status).toBe("revoked");
    expect(await sessionsCollection.findOne({ sessionHash: otherSessionHash })).not.toBeNull();
    expect(set).toHaveBeenCalledOnce();
    expect(set).toHaveBeenCalledWith(sessionHash, expect.objectContaining({ status: "revoked" }));
  });

  it("retries writing the revoked state to cache on a repeated logout", async () => {
    const rawToken = RawSessionToken(randomHex());
    const sessionHash = sha256(rawToken);
    await insertSession(sessionHash);
    const set = vi
      .fn<SessionStore["set"]>()
      .mockImplementationOnce(() =>
        errAsync({
          type: "REDIS_ERROR",
          operation: "EVAL",
          key: sessionHash,
          cause: new Error("Redis unavailable"),
        }),
      )
      .mockImplementationOnce(() => okAsync("revoked" as const));
    const handler = buildHandler(set as SessionStore["set"]);

    const firstResult = await handler(rawToken);
    const retryResult = await handler(rawToken);

    expect(firstResult.isOk()).toBe(true);
    expect(retryResult.isOk()).toBe(true);
    expect((await sessionsCollection.findOne({ sessionHash }))?.status).toBe("revoked");
    expect(set).toHaveBeenCalledTimes(2);
    expect(set).toHaveBeenNthCalledWith(1, sessionHash, expect.objectContaining({ status: "revoked" }));
    expect(set).toHaveBeenNthCalledWith(2, sessionHash, expect.objectContaining({ status: "revoked" }));
  });
});
