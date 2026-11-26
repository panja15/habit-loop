import { z } from "zod";

export const activityScheduleSchema = z
  .object({
    frequency: z.enum(["daily", "weekly", "custom"]),
    daysOfWeek: z.array(z.number().int().min(1).max(7)).nullable().default(null),
    timeOfDay: z
      .string()
      .regex(/^(0[0-9]|1[0-9]|2[0-3]):[0-5][0-9]$/)
      .nullable()
      .default(null),
    timezone: z.string().min(1).nullable().default(null),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
  })
  .passthrough();

export const activityItemSchema = z
  .object({
    id: z.string().uuid(),
    tenantId: z.string().uuid(),
    userId: z.string().uuid(),
    name: z.string().min(1),
    description: z.string().nullable().optional(),
    category: z.string().nullable().optional(),
    status: z.enum(["active", "archived"]),
    schedule: activityScheduleSchema.nullable().optional(),
  })
  .passthrough();

export const activityListResponseSchema = z.object({
  success: z.literal(true),
  data: z.array(activityItemSchema),
  pagination: z
    .object({
      total: z.number().int().nonnegative(),
      page: z.number().int().positive(),
      limit: z.number().int().positive(),
      totalPages: z.number().int().nonnegative(),
    })
    .optional(),
});

export const activityDetailResponseSchema = z.object({
  success: z.literal(true),
  data: activityItemSchema,
});

export const schedulePutResponseSchema = z.object({
  success: z.literal(true),
  message: z.string().optional(),
  data: activityScheduleSchema,
});

const hourSlotArraySchema = z.array(
  z.object({
    hour: z.number().int().min(0).max(23),
    completed: z.number().int().nonnegative(),
  }),
);

const weekdaySlotArraySchema = z.array(
  z.object({
    weekday: z.number().int().min(1).max(7),
    completed: z.number().int().nonnegative(),
  }),
);

const hourCountMapSchema = z.record(
  z.string().regex(/^(0?[0-9]|1[0-9]|2[0-3])$/),
  z.number().int().nonnegative(),
);

const weekdayCountMapSchema = z.record(
  z.string().regex(/^[1-7]$/),
  z.number().int().nonnegative(),
);

export interface AnalyticsTimingDto {
  activityId?: string;
  totalCompleted: number;
  byHour: Record<number, number>;
  byWeekday: Record<number, number>;
}

export interface AnalyticsTrendsDto {
  completed: number;
  missed: number;
  completionRate: number | null;
}

export const analyticsTimingDataSchema = z
  .object({
    activityId: z.string().uuid().optional(),
    totalCompleted: z.number().int().nonnegative().optional(),
    byHour: z.union([hourSlotArraySchema, hourCountMapSchema]),
    byWeekday: z.union([weekdaySlotArraySchema, weekdayCountMapSchema]),
  })
  .passthrough()
  .transform((raw): AnalyticsTimingDto => {
    const byHour: Record<number, number> = {};
    for (let h = 0; h < 24; h++) byHour[h] = 0;

    if (Array.isArray(raw.byHour)) {
      for (const slot of raw.byHour) {
        byHour[slot.hour] = (byHour[slot.hour] ?? 0) + slot.completed;
      }
    } else {
      for (const [key, count] of Object.entries(raw.byHour)) {
        const h = Number.parseInt(key, 10);
        if (h >= 0 && h <= 23) byHour[h] = count;
      }
    }

    const byWeekday: Record<number, number> = {};
    for (let d = 1; d <= 7; d++) byWeekday[d] = 0;

    if (Array.isArray(raw.byWeekday)) {
      for (const slot of raw.byWeekday) {
        byWeekday[slot.weekday] = (byWeekday[slot.weekday] ?? 0) + slot.completed;
      }
    } else {
      for (const [key, count] of Object.entries(raw.byWeekday)) {
        const d = Number.parseInt(key, 10);
        if (d >= 1 && d <= 7) byWeekday[d] = count;
      }
    }

    const sumHours = Object.values(byHour).reduce((acc, v) => acc + v, 0);
    return {
      ...(raw.activityId !== undefined ? { activityId: raw.activityId } : {}),
      totalCompleted: raw.totalCompleted ?? sumHours,
      byHour,
      byWeekday,
    };
  });

export const analyticsTimingResponseSchema = z.object({
  success: z.literal(true),
  data: analyticsTimingDataSchema,
});

const trendPointSchema = z
  .object({
    date: z.string().min(1),
    completed: z.number().int().nonnegative().optional(),
    completedCount: z.number().int().nonnegative().optional(),
    missed: z.number().int().nonnegative().optional(),
    missedCount: z.number().int().nonnegative().optional(),
  })
  .passthrough()
  .refine(
    (p) =>
      (p.completed !== undefined || p.completedCount !== undefined) &&
      (p.missed !== undefined || p.missedCount !== undefined),
    { message: "Trend point must include completed and missed counts" },
  );

const trendsSummaryObjectSchema = z.object({
  completed: z.number().int().nonnegative(),
  missed: z.number().int().nonnegative(),
  completionRate: z.number().min(0).max(100).nullable().optional(),
  series: z.array(trendPointSchema).optional(),
});

const trendsNestedSummarySchema = z.object({
  summary: z.object({
    completed: z.number().int().nonnegative(),
    missed: z.number().int().nonnegative(),
    completionRate: z.number().min(0).max(100).nullable().optional(),
  }),
  series: z.array(trendPointSchema),
});

export const analyticsTrendsDataSchema = z
  .union([
    trendsSummaryObjectSchema,
    trendsNestedSummarySchema,
    z.array(trendPointSchema),
  ])
  .transform((raw): AnalyticsTrendsDto => {
    if (Array.isArray(raw)) {
      let completed = 0;
      let missed = 0;
      for (const item of raw) {
        completed += item.completed ?? item.completedCount ?? 0;
        missed += item.missed ?? item.missedCount ?? 0;
      }
      const total = completed + missed;
      return {
        completed,
        missed,
        completionRate: total > 0 ? completed / total : null,
      };
    }

    const summary = "completed" in raw ? raw : raw.summary;
    const total = summary.completed + summary.missed;
    const rawRate = summary.completionRate;
    const normalizedRate =
      rawRate === undefined
        ? total > 0
          ? summary.completed / total
          : null
        : rawRate !== null && rawRate > 1
          ? rawRate / 100
          : rawRate;

    return {
      completed: summary.completed,
      missed: summary.missed,
      completionRate: normalizedRate,
    };
  });

export const analyticsTrendsResponseSchema = z.object({
  success: z.literal(true),
  data: analyticsTrendsDataSchema,
});

export type ActivityScheduleDto = z.infer<typeof activityScheduleSchema>;
export type ActivityItemDto = z.infer<typeof activityItemSchema>;
