import { err, ok } from "neverthrow";
import type { Result } from "neverthrow";
import { createForbiddenError } from "@project/shared";
import type { ForbiddenError, Action, UserState } from "@project/shared";
import { unverifiedUserGrantsPermission } from "./role-permissions.js";

export type AuthorizeUnverifiedUser = (userState: UserState, action: Action) => Result<void, ForbiddenError>;

export const createAuthorizeUnverifiedUserUseCase = (): AuthorizeUnverifiedUser => (userState, action) => {
  if (userState !== "unverified" || unverifiedUserGrantsPermission(action)) return ok(undefined);

  return err(
    createForbiddenError("This action is blocked. Verify your email to continue.", {
      resource: action.slice(0, action.indexOf(".")),
    }),
  );
};
