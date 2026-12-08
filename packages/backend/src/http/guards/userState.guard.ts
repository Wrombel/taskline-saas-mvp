import type { RequestHandler } from "express";
import type { Action } from "@project/shared";
import { createUnauthorizedError } from "@project/shared";
import { createAuthorizeUnverifiedUserUseCase } from "../../modules/tenant/authorization/authorizeUnverifiedUserUseCase.js";

const authorizeUserAction = createAuthorizeUnverifiedUserUseCase();

export const createUserStateGuard = (action: Action): RequestHandler => (req, res, next) => {
  const userState = req.auth?.userState;
  if (!userState) {
    res.status(401).json(createUnauthorizedError());
    return;
  }

  const result = authorizeUserAction(userState, action);
  if (result.isErr()) {
    res.status(403).json(result.error);
    return;
  }

  next();
};
