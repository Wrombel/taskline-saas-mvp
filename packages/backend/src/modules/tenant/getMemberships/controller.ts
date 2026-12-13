import type { Request, Response } from "express";
import { createUnauthorizedError } from "@project/shared";
import { match } from "ts-pattern";
import { logger } from "#logging";
import type { DatabaseError, MappingError } from "#infrastructure";
import type { GetUserMembershipsHandler } from "./handler.js";

type Dependencies = {
  getUserMembershipsHandler: GetUserMembershipsHandler;
};

type GetUserMembershipsError = DatabaseError | MappingError;

export const createGetUserMembershipsController =
  ({ getUserMembershipsHandler }: Dependencies) =>
  async (req: Request, res: Response): Promise<void> => {
    const userId = req.auth?.userId;
    if (!userId) {
      res.status(401).json(createUnauthorizedError());
      return;
    }

    await getUserMembershipsHandler(userId).match(
      (memberships) => res.status(200).json(memberships),
      (error: GetUserMembershipsError) =>
        match(error)
          .with({ _tag: "DatabaseError" }, (e) => {
            logger.error(e.cause, "DB Error:");
            return res.status(500).json({ error: "Internal server error." });
          })
          .with({ _tag: "MappingError" }, (e) => {
            logger.error(e.cause, "DB Error:");
            return res.status(500).json({ error: "Internal server error." });
          })
          .exhaustive(),
    );
  };
