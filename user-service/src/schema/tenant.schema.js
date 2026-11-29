import { z } from "zod";

export const createTenantSchema = z.object({
  name: z
    .string({
      required_error: "Workspace name is required",
      invalid_type_error: "Workspace name must be a string",
    })
    .trim()
    .min(1, "Workspace name is required")
    .max(80, "Workspace name cannot exceed 80 characters"),
});

export const createInviteSchema = z.object({
  email: z
    .string({
      required_error: "Email is required",
      invalid_type_error: "Email must be a string",
    })
    .trim()
    .email("Invalid email format")
    .max(255),
  role: z.enum(["admin", "member"]).default("member"),
});

export const acceptInviteSchema = z.object({
  token: z
    .string({
      required_error: "Invite token is required",
      invalid_type_error: "Invite token must be a string",
    })
    .trim()
    .min(1, "Invite token is required"),
});

export const updateMemberRoleSchema = z.object({
  role: z.enum(["admin", "member"]),
});
