import { config } from "../config/index.js";
import type { Recommendation, RecommendationState } from "../models/index.js";
import {
  defaultRecommendationRepository,
  type DismissResult,
  type RecommendationRepository,
} from "../repositories/recommendation.repository.js";
import type { ListRecommendationsQuery } from "../schema/recommendation.schema.js";
import type { ActivityItemDto } from "../schema/upstream.schema.js";
import { getActivityById, listActiveActivities } from "./activityApi.js";
import { getActivityTiming, getActivityTrendsLast30Days } from "./analyticsApi.js";
import { mapWithConcurrency, UpstreamError } from "./httpClient.js";
import {
  evaluateActivityRules,
  type RuleThresholds,
} from "./rules/ruleEngine.js";
import AppError from "../utils/appError.js";

export interface StaleMeta {
  stale: boolean;
  lastGeneratedAt: string | null;
}

export interface RefreshInsufficientItem {
  activityId: string;
  totalCompletions: number;
  completionsNeeded: number;
}

export interface RefreshSkippedItem {
  activityId: string;
  reason: "archived" | "no_schedule" | "schedule_ended";
}

export interface RefreshErrorItem {
  activityId: string;
  message: string;
}

export interface RefreshResult {
  items: Recommendation[];
  meta: {
    generatedAt: string;
    cooldown: boolean;
    stale: boolean;
    lastGeneratedAt: string | null;
    insufficientData: RefreshInsufficientItem[];
    skipped: RefreshSkippedItem[];
    errors: RefreshErrorItem[];
  };
}

export interface ListRecommendationsResult {
  items: Recommendation[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  meta: StaleMeta;
}

export interface RefreshUpstreams {
  listActiveActivities: typeof listActiveActivities;
  getActivityById: typeof getActivityById;
  getActivityTiming: typeof getActivityTiming;
  getActivityTrendsLast30Days: typeof getActivityTrendsLast30Days;
}

const DEFAULT_UPSTREAMS: RefreshUpstreams = {
  listActiveActivities,
  getActivityById,
  getActivityTiming,
  getActivityTrendsLast30Days,
};

export function computeStaleStatus(
  states: RecommendationState[],
  now: Date,
): StaleMeta {
  if (states.length === 0) {
    return { stale: true, lastGeneratedAt: null };
  }

  let latestGeneratedAt: Date | null = null;
  let totalEventsSinceGen = 0;
  let anyThresholdReached = false;

  for (const state of states) {
    if (
      state.lastGeneratedAt &&
      (!latestGeneratedAt || state.lastGeneratedAt > latestGeneratedAt)
    ) {
      latestGeneratedAt = state.lastGeneratedAt;
    }
    totalEventsSinceGen += state.eventsSinceGeneration;
    if (state.eventsSinceGeneration >= config.STALE_EVENT_THRESHOLD) {
      anyThresholdReached = true;
    }
  }

  if (!latestGeneratedAt) {
    return { stale: true, lastGeneratedAt: null };
  }

  const ttlMs = config.REGEN_TTL_HOURS * 60 * 60 * 1000;
  const isExpiredTtl = now.getTime() - latestGeneratedAt.getTime() >= ttlMs;
  const stale =
    anyThresholdReached ||
    totalEventsSinceGen >= config.STALE_EVENT_THRESHOLD ||
    isExpiredTtl;

  return {
    stale,
    lastGeneratedAt: latestGeneratedAt.toISOString(),
  };
}

function getThresholdsFromConfig(): RuleThresholds {
  return {
    minCompletions: config.MIN_COMPLETIONS,
    timingMinShare: config.TIMING_MIN_SHARE,
    timingMinDiffHours: config.TIMING_MIN_DIFF_HOURS,
    lowRate: config.LOW_RATE,
    reducedDays: config.REDUCED_DAYS,
    minRecentLogs: config.MIN_RECENT_LOGS,
  };
}

export class RecommendationService {
  constructor(
    private readonly repo: RecommendationRepository = defaultRecommendationRepository,
    private readonly upstreams: RefreshUpstreams = DEFAULT_UPSTREAMS,
  ) {}

  async list(
    tenantId: string,
    userId: string,
    query: ListRecommendationsQuery,
    now: Date = new Date(),
  ): Promise<ListRecommendationsResult> {
    const [{ items, total }, states] = await Promise.all([
      this.repo.listRecommendations({
        tenantId,
        userId,
        status: query.status,
        activityId: query.activityId,
        page: query.page,
        limit: query.limit,
        now,
      }),
      this.repo.findStatesForUser(tenantId, userId, query.activityId),
    ]);

    return {
      items,
      pagination: {
        total,
        page: query.page,
        limit: query.limit,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
      meta: computeStaleStatus(states, now),
    };
  }

  async getById(
    id: string,
    tenantId: string,
    userId: string,
  ): Promise<Recommendation> {
    const rec = await this.repo.findByIdForUser(id, tenantId, userId);
    if (!rec) {
      throw AppError.notFound("Recommendation not found", "NOT_FOUND");
    }
    return rec;
  }

  async dismiss(
    id: string,
    tenantId: string,
    userId: string,
    now: Date = new Date(),
  ): Promise<DismissResult> {
    return this.repo.dismissForUser(id, tenantId, userId, now);
  }

  async refresh(params: {
    tenantId: string;
    userId: string;
    authHeader: string;
    correlationId?: string;
    activityId?: string;
    now?: Date;
  }): Promise<RefreshResult> {
    const now = params.now ?? new Date();
    const { tenantId, userId, authHeader, correlationId, activityId } = params;

    // 1. Check per-user cooldown
    const latestGen = await this.repo.getLatestGeneratedAt(
      tenantId,
      userId,
      activityId,
    );
    const cooldownMs = config.REFRESH_COOLDOWN_SECONDS * 1000;
    if (latestGen && now.getTime() - latestGen.getTime() < cooldownMs) {
      const cached = await this.repo.listActivePendingForUser(
        tenantId,
        userId,
        now,
        activityId,
      );
      return {
        items: cached,
        meta: {
          generatedAt: latestGen.toISOString(),
          cooldown: true,
          stale: false,
          lastGeneratedAt: latestGen.toISOString(),
          insufficientData: [],
          skipped: [],
          errors: [],
        },
      };
    }

    // 2. Fetch candidate activities from Activity Service
    let activities: ActivityItemDto[];
    try {
      if (activityId) {
        const single = await this.upstreams.getActivityById(
          activityId,
          authHeader,
          correlationId,
        );
        activities = [single];
      } else {
        activities = await this.upstreams.listActiveActivities(
          authHeader,
          correlationId,
          config.MAX_ACTIVITIES,
        );
      }
    } catch (err) {
      if (err instanceof UpstreamError && err.kind === "not_found") {
        throw AppError.notFound("Activity not found", "ACTIVITY_NOT_FOUND");
      }
      throw AppError.serviceUnavailable(
        "Activity Service is currently unavailable",
        "UPSTREAM_UNAVAILABLE",
      );
    }

    if (activities.length === 0) {
      const items = await this.repo.listActivePendingForUser(
        tenantId,
        userId,
        now,
        activityId,
      );
      return {
        items,
        meta: {
          generatedAt: now.toISOString(),
          cooldown: false,
          stale: false,
          lastGeneratedAt: now.toISOString(),
          insufficientData: [],
          skipped: [],
          errors: [],
        },
      };
    }

    const thresholds = getThresholdsFromConfig();
    const expiresAt = new Date(
      now.getTime() + config.RECOMMENDATION_TTL_DAYS * 24 * 60 * 60 * 1000,
    );

    const insufficientData: RefreshInsufficientItem[] = [];
    const skipped: RefreshSkippedItem[] = [];
    const errors: RefreshErrorItem[] = [];
    let unavailableFailures = 0;

    await mapWithConcurrency(
      activities,
      config.UPSTREAM_CONCURRENCY,
      async (summaryActivity) => {
        try {
          const detail = activityId
            ? summaryActivity
            : await this.upstreams.getActivityById(
                summaryActivity.id,
                authHeader,
                correlationId,
              );

          if (detail.status === "archived") {
            skipped.push({ activityId: detail.id, reason: "archived" });
            await this.repo.saveActivityRecommendations({
              tenantId,
              userId,
              activityId: detail.id,
              candidates: [],
              now,
              expiresAt,
            });
            return;
          }

          if (!detail.schedule) {
            skipped.push({ activityId: detail.id, reason: "no_schedule" });
            await this.repo.saveActivityRecommendations({
              tenantId,
              userId,
              activityId: detail.id,
              candidates: [],
              now,
              expiresAt,
            });
            return;
          }

          const [timing, trends] = await Promise.all([
            this.upstreams.getActivityTiming(detail.id, authHeader, correlationId),
            this.upstreams.getActivityTrendsLast30Days(
              detail.id,
              now,
              authHeader,
              correlationId,
            ),
          ]);

          const evaluation = evaluateActivityRules({
            activity: detail,
            timing,
            trends,
            now,
            thresholds,
          });

          if (evaluation.status === "skipped") {
            skipped.push({
              activityId: evaluation.activityId,
              reason: evaluation.skipReason,
            });
          } else if (evaluation.status === "insufficient_data") {
            insufficientData.push({
              activityId: evaluation.activityId,
              totalCompletions: evaluation.totalCompletions,
              completionsNeeded: evaluation.completionsNeeded,
            });
          }

          await this.repo.saveActivityRecommendations({
            tenantId,
            userId,
            activityId: detail.id,
            candidates: evaluation.candidates,
            now,
            expiresAt,
          });
        } catch (err) {
          if (err instanceof UpstreamError) {
            if (err.kind === "unavailable" || err.kind === "invalid_payload") {
              unavailableFailures += 1;
            }
            errors.push({
              activityId: summaryActivity.id,
              message: `Failed to fetch analytics or schedule from ${err.upstreamName}`,
            });
          } else {
            errors.push({
              activityId: summaryActivity.id,
              message: "Unexpected error evaluating activity",
            });
          }
        }
      },
    );

    if (unavailableFailures > 0 && unavailableFailures === activities.length) {
      throw AppError.serviceUnavailable(
        "Upstream Analytics or Activity services are currently unavailable",
        "UPSTREAM_UNAVAILABLE",
      );
    }

    const items = await this.repo.listActivePendingForUser(
      tenantId,
      userId,
      now,
      activityId,
    );

    return {
      items,
      meta: {
        generatedAt: now.toISOString(),
        cooldown: false,
        stale: false,
        lastGeneratedAt: now.toISOString(),
        insufficientData,
        skipped,
        errors,
      },
    };
  }
}

export const recommendationService = new RecommendationService();
