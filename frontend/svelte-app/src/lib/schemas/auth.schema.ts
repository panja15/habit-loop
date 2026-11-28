import { z } from "zod";

export const roleSchema = z.enum(["admin", "member"]);
export type Role = z.infer<typeof roleSchema>;

export const registerInputSchema = z
  .object({
    tenantName: z.string().trim().max(150).optional(),
    inviteToken: z.string().trim().min(1).optional(),
    email: z.string().trim().email("Enter a valid email address").max(255),
    password: z.string().min(8, "Password must be at least 8 characters"),
  })
  .refine((data) => Boolean(data.inviteToken) || Boolean(data.tenantName && data.tenantName.length > 0), {
    message: "Workspace name is required unless registering with an invite",
    path: ["tenantName"],
  });

export const loginInputSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export const selectTenantInputSchema = z.object({
  tenantId: z.string().min(1, "Please select a workspace"),
});

export const tenantSummarySchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  role: roleSchema,
});

export const registerResponseSchema = z.object({
  user: z.object({ id: z.string().uuid(), email: z.string() }),
  tenant: tenantSummarySchema,
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
});

export const loginResponseSchema = z.object({
  user: z.object({ id: z.string().uuid(), email: z.string() }),
  tenants: z.array(tenantSummarySchema),
  accessToken: z.string().min(1),
  token: z.string().min(1).optional(),
});

export const selectTenantResponseSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  tenant: tenantSummarySchema,
});

export const refreshResponseSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
});

export type TenantSummary = z.infer<typeof tenantSummarySchema>;
export type RegisterInput = z.infer<typeof registerInputSchema>;
export type LoginInput = z.infer<typeof loginInputSchema>;
export type SelectTenantInput = z.infer<typeof selectTenantInputSchema>;
export type RegisterResponse = z.infer<typeof registerResponseSchema>;
export type LoginResponse = z.infer<typeof loginResponseSchema>;
export type SelectTenantResponse = z.infer<typeof selectTenantResponseSchema>;
export type RefreshResponse = z.infer<typeof refreshResponseSchema>;
