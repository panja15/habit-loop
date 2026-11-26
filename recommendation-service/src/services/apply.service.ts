import { config } from "../config/index.js";
import type { Recommendation } from "../models/index.js";
import {
  defaultRecommendationRepository,
  type ClaimedRecommendationRow,
  type RecommendationRepository,
} from "../repositories/recommendation.repository.js";
import type { ActivityScheduleDto } from "../schema/upstream.schema.js";
import {
  getActivityById,
  updateActivitySchedule,
  type ScheduleUpdatePayload,
} from "./activityApi.js";
import { UpstreamError } from "./httpClient.js";
import {
  applyProposedSchedule,
  schedulesEqual,
  toScheduleSnapshot,
} from "./rules/scheduleHelpers.js";
import AppError from "../utils/appError.js";

export interface ApplyResult {
  recommendation: Recommendation | ClaimedRecommendationRow;
  schedule: ActivityScheduleDto | null;
  alreadyApplied: boolean;
}

export interface ApplyUpstreams {
  getActivityById: typeof getActivityById;
  updateActivitySchedule: typeof updateActivitySchedule;
}

const DEFAULT_APPLY_UPSTREAMS: ApplyUpstreams = {
  getActivityById,
  updateActivitySchedule,
};

export class ApplyService {
  constructor(
    private readonly repo: RecommendationRepository = defaultRecommendationRepository,
    private readonly upstreams: ApplyUpstreams = DEFAULT_APPLY_UPSTREAMS,
  ) {}

  async apply(params: {
    id: string;
    tenantId: string;
    userId: string;
    authHeader: string;
    correlationId?: string;
    now?: Date;
  }): Promise<ApplyResult> {
    const now = params.now ?? new Date();
    const { id, tenantId, userId, authHeader, correlationId } = params;
    const lockCutoff = new Date(
      now.getTime() - config.APPLY_LOCK_SECONDS * 1000,
    );

    // 1. Check initial state / handle idempotent applied or expired before claiming
    const initial = await this.repo.findByIdForUser(id, tenantId, userId);
    if (!initial) {
      throw AppError.notFound("Recommendation not found", "NOT_FOUND");
    }

    if (initial.status === "applied") {
      return {
        recommendation: initial,
        schedule: null,
        alreadyApplied: true,
      };
    }

    if (initial.status === "pending" && initial.expiresAt <= now) {
      await this.repo.markExpiredIfNeeded(id, tenantId, userId, now);
      throw AppError.conflict(
        "Recommendation has expired",
        "RECOMMENDATION_EXPIRED",
      );
    }

    if (
      initial.status === "dismissed" ||
      initial.status === "superseded" ||
      initial.status === "expired"
    ) {
      throw AppError.conflict(
        `Cannot apply recommendation with status '${initial.status}'`,
        "INVALID_RECOMMENDATION_STATE",
      );
    }

    // 2. Atomically claim pending (or stale applying lock)
    const claimed = await this.repo.claimForApply(
      id,
      tenantId,
      userId,
      now,
      lockCutoff,
    );

    if (!claimed) {
      const current = await this.repo.findByIdForUser(id, tenantId, userId);
      if (!current) {
        throw AppError.notFound("Recommendation not found", "NOT_FOUND");
      }
      if (current.status === "applied") {
        return {
          recommendation: current,
          schedule: null,
          alreadyApplied: true,
        };
      }
      throw AppError.conflict(
        `Recommendation is currently '${current.status}' and cannot be applied`,
        "APPLY_CONFLICT",
      );
    }

    // From this point on, any failure MUST either finalize (superseded/applied) or release lock back to pending
    try {
      const activity = await this.upstreams
        .getActivityById(claimed.activityId, authHeader, correlationId)
        .catch(async (err: unknown) => {
          if (err instanceof UpstreamError && err.kind === "not_found") {
            await this.repo.markSuperseded(id, tenantId, userId);
            throw AppError.conflict(
              "Associated activity no longer exists",
              "RECOMMENDATION_OUTDATED",
            );
          }
          await this.repo.revertToPending(id, tenantId, userId);
          throw AppError.serviceUnavailable(
            "Activity Service is currently unavailable",
            "UPSTREAM_UNAVAILABLE",
          );
        });

      if (activity.status === "archived" || !activity.schedule) {
        await this.repo.markSuperseded(id, tenantId, userId);
        throw AppError.conflict(
          "Activity is archived or has no active schedule",
          "RECOMMENDATION_OUTDATED",
        );
      }

      const currentSnapshot = toScheduleSnapshot(activity.schedule);
      if (!schedulesEqual(currentSnapshot, claimed.scheduleSnapshot)) {
        await this.repo.markSuperseded(id, tenantId, userId);
        throw AppError.conflict(
          "Activity schedule changed since this recommendation was generated; please refresh",
          "RECOMMENDATION_OUTDATED",
        );
      }

      // 3. Build strict merged PUT payload preserving startDate and endDate
      const merged = applyProposedSchedule(
        currentSnapshot,
        claimed.proposedSchedule,
      );
      const putPayload: ScheduleUpdatePayload = {
        frequency: merged.frequency,
        daysOfWeek: merged.frequency === "daily" ? null : merged.daysOfWeek,
        timeOfDay: merged.timeOfDay,
        timezone: merged.timezone,
        startDate: currentSnapshot.startDate,
        endDate: currentSnapshot.endDate,
      };

      let updatedSchedule: ActivityScheduleDto;
      try {
        updatedSchedule = await this.upstreams.updateActivitySchedule(
          claimed.activityId,
          putPayload,
          authHeader,
          correlationId,
        );
      } catch (err) {
        if (err instanceof UpstreamError) {
          if (err.kind === "validation") {
            await this.repo.revertToPending(id, tenantId, userId);
            throw AppError.unprocessable(
              "Activity Service rejected the proposed schedule",
              "INVALID_PROPOSED_SCHEDULE",
            );
          }
          if (err.kind === "not_found") {
            await this.repo.markSuperseded(id, tenantId, userId);
            throw AppError.conflict(
              "Associated activity no longer exists",
              "RECOMMENDATION_OUTDATED",
            );
          }
        }
        await this.repo.revertToPending(id, tenantId, userId);
        throw AppError.serviceUnavailable(
          "Failed to update schedule in Activity Service",
          "UPSTREAM_UNAVAILABLE",
        );
      }

      const finalized = await this.repo.markApplied(id, tenantId, userId, now);
      return {
        recommendation: finalized ?? claimed,
        schedule: updatedSchedule,
        alreadyApplied: false,
      };
    } catch (err) {
      if (!(err instanceof AppError)) {
        await this.repo.revertToPending(id, tenantId, userId);
      }
      throw err;
    }
  }
}

export const applyService = new ApplyService();
