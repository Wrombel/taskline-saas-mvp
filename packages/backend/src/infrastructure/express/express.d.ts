import type { AuthContext } from "../../modules/identity/authenticate/auth-context.js";
import type { TenantContext } from "../../modules/tenant/authorization/tenantContextUseCase.js";

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
      tenantContext?: TenantContext;
    }
  }
}

export {};
