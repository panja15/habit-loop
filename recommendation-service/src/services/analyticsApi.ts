import { config } from "../config/index.js";
import {
  analyticsTimingResponseSchema,
  analyticsTrendsResponseSchema,
  type AnalyticsTimingDto,
  type AnalyticsTrendsDto,
} from "../schema/upstream.schema.js";
import { callUpstreamJson } from "./httpClient.js";

export async function getActivityTiming(
  activityId: string,
  authHeader: string,
  correlationId?: string,
): Promise<AnalyticsTimingDto> {
  const query = new URLSearchParams({ activityId }).toString();
  const res = await callUpstreamJson(
    {
      baseUrl: config.ANALYTICS_SERVICE_URL,
      path: `/api/v1/analytics/timing?${query}`,
      method: "GET",
      authHeader,
      correlationId,
      upstreamName: "analytics-service",
    },
    analyticsTimingResponseSchema,
  );
  return res.data;
}

export async function getActivityTrendsLast30Days(
  activityId: string,
  now: Date,
  authHeader: string,
  correlationId?: string,
): Promise<AnalyticsTrendsDto> {
  const to = now.toISOString().slice(0, 10);
  const fromDate = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000);
  const from = fromDate.toISOString().slice(0, 10);

  const query = new URLSearchParams({
    from,
    to,
    granularity: "day",
    activityId,
  }).toString();

  const res = await callUpstreamJson(
    {
      baseUrl: config.ANALYTICS_SERVICE_URL,
      path: `/api/v1/analytics/trends?${query}`,
      method: "GET",
      authHeader,
      correlationId,
      upstreamName: "analytics-service",
    },
    analyticsTrendsResponseSchema,
  );
  return res.data;
}
