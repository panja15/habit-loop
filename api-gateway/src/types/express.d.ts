import "express-serve-static-core";

export interface GatewayUser {
  id?: string;
  sub?: string;
  tenantId?: string;
  role?: string;
  emp_code?: string;
}

declare module "express-serve-static-core" {
  interface Request {
    user?: GatewayUser;
    correlationId?: string;
  }
}
