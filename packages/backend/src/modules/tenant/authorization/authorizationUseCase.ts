import { err, ok } from "neverthrow";
import type { Result } from "neverthrow";
import { createForbiddenError } from "@project/shared";
import type { ForbiddenError } from "@project/shared";
import type { Action } from "@project/shared";
import type { TenantContext } from "./tenantContextUseCase.js";
import { roleGrantsPermission } from "./role-permissions.js";
import { MEMBERSHIP_STATUS } from "@project/shared";
export type Authorize = (context: TenantContext, action: Action) => Result<TenantContext, ForbiddenError>;

export const createAuthorizationUseCase = (): Authorize => (context, action) => {
  if (context.membership.status === MEMBERSHIP_STATUS.SUSPENDED) {
    return err(createForbiddenError("Tenant membership is temporarily suspended.", { resource: "membership" }));
  }
  if (context.membership.status === MEMBERSHIP_STATUS.REVOKED) {
    return err(createForbiddenError("Tenant membership has been permanently revoked.", { resource: "membership" }));
  }
  if (context.membership.status !== MEMBERSHIP_STATUS.ACTIVE) {
    return err(createForbiddenError("Tenant membership is not active.", { resource: "membership" }));
  }

  return roleGrantsPermission(context.membership.tenantRole, action)
    ? ok(context)
    : err(
        createForbiddenError("You do not have permission to perform this action.", {
          resource: action.slice(0, action.indexOf(".")),
          requiredRole: context.membership.tenantRole,
        }),
      );
};
