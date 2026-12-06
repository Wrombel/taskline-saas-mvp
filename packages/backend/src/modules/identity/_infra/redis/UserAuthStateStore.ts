import type { ResultAsync } from "neverthrow";
import type { RedisStoreError } from "#infrastructure";
import type { UserId } from "@project/shared";
import type { AuthState } from "../../authenticate/auth-state.js";

export type UserAuthStateStore = {
  get(userId: UserId): ResultAsync<AuthState | null, RedisStoreError>;
  set(userId: UserId, authState: AuthState): ResultAsync<boolean, RedisStoreError>;
};
