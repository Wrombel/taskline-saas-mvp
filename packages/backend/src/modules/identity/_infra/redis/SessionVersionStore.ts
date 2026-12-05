import type { ResultAsync } from "neverthrow";
import type { RedisStoreError } from "#infrastructure";
import type { SessionVersion, UserId } from "@project/shared";

export type SessionVersionStore = {
  get(userId: UserId): ResultAsync<SessionVersion | null, RedisStoreError>;
  set(userId: UserId, version: SessionVersion): ResultAsync<boolean, RedisStoreError>;
};
