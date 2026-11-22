import { z } from "zod";

export const createHabitSchema = z.object({
  name: z
    .string({ required_error: "Habit name is required" })
    .trim()
    .min(1, "Habit name cannot be empty")
    .max(255, "Habit name must be at most 255 characters"),
  description: z.string().trim().max(2000).optional().nullable(),
});

export const updateHabitSchema = z
  .object({
    name: z.string().trim().min(1, "Habit name cannot be empty").max(255).optional(),
    description: z.string().trim().max(2000).optional().nullable(),
    status: z.enum(["active", "archived"]).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided for update",
  });

export const habitIdParamSchema = z
  .object({
    id: z.string().uuid("Invalid habit ID format; must be a valid UUID"),
  })
  .strict("Unexpected route parameter");

export const listHabitsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(["active", "archived", "all"]).default("active"),
});

