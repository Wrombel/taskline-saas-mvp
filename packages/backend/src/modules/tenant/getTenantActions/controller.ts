import type { Request, Response } from "express";
import type { GetTenantActionsHandler } from "./handler.js";

type Dependencies = {
  getTenantActionsHandler: GetTenantActionsHandler;
};

export const createGetTenantActionsController =
  ({ getTenantActionsHandler }: Dependencies) =>
  (req: Request, res: Response): void => {
    const context = req.tenantContext;
    if (!context) {
      res.status(500).json({ error: "Tenant context is unavailable." });
      return;
    }

    res.status(200).json({
      tenant: { name: context.tenant.name, state: context.tenant.status },
      actions: getTenantActionsHandler(context.membership.tenantRole),
    });
  };
