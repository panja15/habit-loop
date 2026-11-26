import "express-serve-static-core";
import type { AuthContext } from "./auth.types.js";

declare module "express-serve-static-core" {
  interface Request {
    auth?: AuthContext;
    correlationId?: string;
  }
}
