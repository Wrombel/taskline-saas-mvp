import type { Request, Response } from "express";
import { AddInvitationRequestSchema, createUnauthorizedError } from "@project/shared";
import { match } from "ts-pattern";
import type { DatabaseError, MappingError } from "#infrastructure";
import { logger } from "#logging";
import type { AddInvitationHandler } from "./handler.js";
import type { MembershipAlreadyExistsError } from "../_domain/membership/membership.errors.js";

type Dependencies = { addInvitationHandler: AddInvitationHandler };
type HandlerError =
  | DatabaseError
  | MappingError
  | MembershipAlreadyExistsError
  | { _tag: "UserNotFoundError"; message: string }
  | { _tag: "TenantMemberLimitReachedError"; message: string };

export const createAddInvitationController =
  ({ addInvitationHandler }: Dependencies) =>
  async (req: Request, res: Response): Promise<void> => {
    const userId = req.auth?.userId;
    const tenant = req.tenantContext?.tenant;
    if (!userId || !tenant) {
      res.status(401).json(createUnauthorizedError());
      return;
    }
    const request = AddInvitationRequestSchema.safeParse(req.body);
    if (!request.success) {
      res.status(400).json({ error: "ValidationFailed", details: request.error });
      return;
    }
    await addInvitationHandler(tenant, userId, request.data).match(
      () => res.status(201).json({ message: "Invitation created" }),
      (error: HandlerError) =>
        match(error)
          .with({ _tag: "UserNotFoundError" }, (e) => res.status(404).json({ error: e.message }))
          .with({ _tag: "TenantMemberLimitReachedError" }, (e) => res.status(403).json({ error: e.message }))
          .with({ _tag: "MembershipAlreadyExistsError" }, (e) => res.status(409).json({ error: e.message }))
          .with({ _tag: "DatabaseError" }, (e) => {
            logger.error(e.cause, "DB Error:");
            return res.status(500).json({ error: "Internal server error." });
          })
          .with({ _tag: "MappingError" }, (e) => {
            logger.error(e, "Mapping Error:");
            return res.status(500).json({ error: "Internal server error." });
          })
          .exhaustive(),
    );
  };
