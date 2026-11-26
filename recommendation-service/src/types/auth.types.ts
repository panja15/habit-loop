export type Role = "admin" | "member";

export interface AuthContext {
  userId: string;
  tenantId: string;
  role: Role;
}
