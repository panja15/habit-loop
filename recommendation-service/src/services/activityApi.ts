import { config } from "../config/index.js";
import {
  activityDetailResponseSchema,
  activityListResponseSchema,
  schedulePutResponseSchema,
  type ActivityItemDto,
  type ActivityScheduleDto,
} from "../schema/upstream.schema.js";
import { callUpstreamJson } from "./httpClient.js";

export interface ScheduleUpdatePayload {
  frequency: "daily" | "weekly" | "custom";
  daysOfWeek?: number[] | null;
  timeOfDay?: string | null;
  timezone?: string | null;
  startDate: string;
  endDate?: string | null;
}

export async function listActiveActivities(
  authHeader: string,
  correlationId?: string,
  limit = config.MAX_ACTIVITIES,
): Promise<ActivityItemDto[]> {
  const cappedLimit = Math.min(Math.max(1, limit), 100);
  const res = await callUpstreamJson(
    {
      baseUrl: config.ACTIVITY_SERVICE_URL,
      path: `/api/v1/activities?status=active&page=1&limit=${cappedLimit}`,
      method: "GET",
      authHeader,
      correlationId,
      upstreamName: "activity-service",
    },
    activityListResponseSchema,
  );
  return res.data.slice(0, config.MAX_ACTIVITIES);
}

export async function getActivityById(
  activityId: string,
  authHeader: string,
  correlationId?: string,
): Promise<ActivityItemDto> {
  const res = await callUpstreamJson(
    {
      baseUrl: config.ACTIVITY_SERVICE_URL,
      path: `/api/v1/activities/${encodeURIComponent(activityId)}`,
      method: "GET",
      authHeader,
      correlationId,
      upstreamName: "activity-service",
    },
    activityDetailResponseSchema,
  );
  return res.data;
}

export async function updateActivitySchedule(
  activityId: string,
  payload: ScheduleUpdatePayload,
  authHeader: string,
  correlationId?: string,
): Promise<ActivityScheduleDto> {
  const cleanPayload: ScheduleUpdatePayload = {
    frequency: payload.frequency,
    startDate: payload.startDate,
    endDate: payload.endDate ?? null,
    timeOfDay: payload.timeOfDay ?? null,
    timezone: payload.timezone ?? null,
    ...(payload.frequency === "daily"
      ? { daysOfWeek: null }
      : { daysOfWeek: payload.daysOfWeek ?? [] }),
  };

  const res = await callUpstreamJson(
    {
      baseUrl: config.ACTIVITY_SERVICE_URL,
      path: `/api/v1/activities/${encodeURIComponent(activityId)}/schedule`,
      method: "PUT",
      authHeader,
      correlationId,
      body: cleanPayload,
      upstreamName: "activity-service",
    },
    schedulePutResponseSchema,
  );
  return res.data;
}
