import { z } from "zod";

export const registerSchema = z
  .object({
    tenantName: z
      .string({
        invalid_type_error: "Tenant name must be a string",
      })
      .trim()
      .min(1, "Tenant name is required")
      .max(150, "Tenant name cannot exceed 150 characters")
      .optional(),
    inviteToken: z
      .string({
        invalid_type_error: "Invite token must be a string",
      })
      .trim()
      .min(1, "Invite token cannot be empty")
      .optional(),
    email: z
      .string({
        required_error: "Email is required",
        invalid_type_error: "Email must be a string",
      })
      .trim()
      .min(1, "Email is required")
      .email("Invalid email format")
      .max(255, "Email cannot exceed 255 characters"),
    password: z
      .string({
        required_error: "Password is required",
        invalid_type_error: "Password must be a string",
      })
      .min(8, "Password must be at least 8 characters long"),
  })
  .refine((data) => Boolean(data.inviteToken) || Boolean(data.tenantName), {
    message: "Tenant name is required unless registering with an invite token",
    path: ["tenantName"],
  });

export const loginSchema = z.object({
  email: z
    .string({
      required_error: "Email is required",
      invalid_type_error: "Email must be a string",
    })
    .trim()
    .min(1, "Email is required")
    .email("Invalid email format"),
  password: z
    .string({
      required_error: "Password is required",
      invalid_type_error: "Password must be a string",
    })
    .min(1, "Password is required"),
});

export const selectTenantSchema = z.object({
  tenantId: z
    .string({
      required_error: "Tenant ID is required",
      invalid_type_error: "Tenant ID must be a string",
    })
    .trim()
    .min(1, "Tenant ID is required"),
});

export const refreshTokenSchema = z.object({
  refreshToken: z
    .string({
      required_error: "Refresh token is required",
      invalid_type_error: "Refresh token must be a string",
    })
    .trim()
    .min(1, "Refresh token is required"),
});

export const logoutSchema = z.object({
  refreshToken: z
    .string({
      required_error: "Refresh token is required",
      invalid_type_error: "Refresh token must be a string",
    })
    .trim()
    .min(1, "Refresh token is required"),
});
