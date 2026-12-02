import type { RequestHandler } from "express";
import { createUnauthorizedError } from "@project/shared";
import type { UserId } from "@project/shared";
import type { Action } from "../../modules/tenant/authorization/action.js";
import type { TenantContext } from "../../modules/tenant/authorization/tenantContextUseCase.js";
import type { createTenantContextUseCase } from "../../modules/tenant/authorization/tenantContextUseCase.js";
import type { createAuthorizationUseCase } from "../../modules/tenant/authorization/authorizationUseCase.js";

type TenantContextResolver = ReturnType<typeof createTenantContextUseCase>;
type Authorize = ReturnType<typeof createAuthorizationUseCase>;

type Dependencies = {
  getTenantContext: TenantContextResolver;
  authorize: Authorize;
};

export const createTenantGuard =
  ({ getTenantContext, authorize }: Dependencies,
  action: Action): RequestHandler =>
  async (req, res, next) => {
    const userId = req.auth?.userId;
    const slug = req.params.slug;

    if (!userId || typeof slug !== "string") {
      res.status(401).json(createUnauthorizedError());
      return;
    }

    const contextResult = await getTenantContext(slug as Parameters<TenantContextResolver>[0], userId as UserId);
    if (contextResult.isErr()) {
      if ("_tag" in contextResult.error && contextResult.error._tag === "UnauthorizedError") {
        res.status(401).json(contextResult.error);
      } else {
        next(contextResult.error);
      }
      return;
    }

    const authorizationResult = authorize(contextResult.value, action);
    if (authorizationResult.isErr()) {
      res.status(403).json(authorizationResult.error);
      return;
    }

    req.tenantContext = authorizationResult.value as TenantContext;
    next();
  };
