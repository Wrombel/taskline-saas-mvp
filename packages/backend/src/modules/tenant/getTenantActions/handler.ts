import type { Action } from "@project/shared";
import { ROLE_PERMISSIONS, type Role } from "../authorization/role-permissions.js";

export type GetTenantActionsHandler = (role: Role) => Action[];

export const createGetTenantActionsHandler = (): GetTenantActionsHandler => (role) =>
  [...ROLE_PERMISSIONS[role]];
