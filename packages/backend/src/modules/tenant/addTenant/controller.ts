import type { Request, Response } from "express";
import { CreateTenantRequestSchema, createUnauthorizedError } from "@project/shared";
import { match } from "ts-pattern";
import type { DatabaseError } from "#infrastructure";
import { logger } from "#logging";
import type { AddTenantHandler } from "./handler.js";
import type { TenantLimitReachedError, TenantSlugAlreadyExistsError } from "../_domain/tenant/tenant.errors.js";
import type { MembershipAlreadyExistsError } from "../_domain/membership/membership.errors.js";

type Dependencies = {
  addTenantHandler: AddTenantHandler;
};

type AddTenantError =
  | DatabaseError
  | MembershipAlreadyExistsError
  | TenantLimitReachedError
  | TenantSlugAlreadyExistsError;

export const createAddTenantController =
  ({ addTenantHandler }: Dependencies) =>
  async (req: Request, res: Response): Promise<void> => {
    const userId = req.auth?.userId;
    if (!userId) {
      res.status(401).json(createUnauthorizedError());
      return;
    }

    const request = CreateTenantRequestSchema.safeParse(req.body);
    if (!request.success) {
      res.status(400).json({
        error: "ValidationFailed",
        details: request.error,
      });
      return;
    }

    await addTenantHandler(userId, request.data).match(
      () => res.status(201).json({ message: "Tenant created" }),
      (error: AddTenantError) =>
        match(error)
          .with({ _tag: "TenantSlugAlreadyExistsError" }, (e) => res.status(409).json({ error: e.message }))
          .with({ _tag: "MembershipAlreadyExistsError" }, (e) => res.status(409).json({ error: e.message }))
          .with({ _tag: "TenantLimitReachedError" }, (e) => res.status(403).json({ error: e.message }))
          .with({ _tag: "DatabaseError" }, (e) => {
            logger.error(e.cause, "DB Error:");
            return res.status(500).json({ error: "Internal server error." });
          })
          .exhaustive(),
    );
  };
