import { Op, QueryTypes, UniqueConstraintError, type Transaction } from "sequelize";
import { v4 as uuidv4 } from "uuid";
import { config } from "../config/index.js";
import {
  sequelize,
  Recommendation,
  RecommendationState,
  type ProposedSchedule,
  type RecommendationConfidence,
  type RecommendationStatus,
  type RecommendationType,
  type ScheduleSnapshot,
} from "../models/index.js";
import type { RecommendationCandidate } from "../services/rules/ruleEngine.js";
import AppError from "../utils/appError.js";

export function qualifiedTable(tableName: string): string {
  return config.DB_SCHEMA
    ? `"${config.DB_SCHEMA}"."${tableName}"`
    : `"${tableName}"`;
}

export interface ClaimedRecommendationRow {
  id: string;
  tenantId: string;
  userId: string;
  activityId: string;
  type: RecommendationType;
  status: RecommendationStatus;
  title: string;
  reason: string;
  confidence: RecommendationConfidence;
  evidence: Record<string, unknown>;
  proposedSchedule: ProposedSchedule;
  scheduleSnapshot: ScheduleSnapshot;
  contentHash: string;
  generatedAt: Date;
  expiresAt: Date;
  respondedAt: Date | null;
  applyingAt: Date | null;
  appliedAt: Date | null;
}

export interface ListRecommendationsRepoParams {
  tenantId: string;
  userId: string;
  status: RecommendationStatus;
  activityId?: string;
  page: number;
  limit: number;
  now: Date;
}

export interface DismissResult {
  recommendation: Recommendation;
  alreadyDismissed: boolean;
}

export class RecommendationRepository {
  async findStatesForUser(
    tenantId: string,
    userId: string,
    activityId?: string,
  ): Promise<RecommendationState[]> {
    const where: { tenantId: string; userId: string; activityId?: string } = {
      tenantId,
      userId,
    };
    if (activityId) {
      where.activityId = activityId;
    }
    return RecommendationState.findAll({ where });
  }

  async getLatestGeneratedAt(
    tenantId: string,
    userId: string,
    activityId?: string,
  ): Promise<Date | null> {
    const states = await this.findStatesForUser(tenantId, userId, activityId);
    let latest: Date | null = null;
    for (const s of states) {
      if (s.lastGeneratedAt && (!latest || s.lastGeneratedAt > latest)) {
        latest = s.lastGeneratedAt;
      }
    }
    return latest;
  }

  async listRecommendations(params: ListRecommendationsRepoParams): Promise<{
    items: Recommendation[];
    total: number;
  }> {
    const offset = (params.page - 1) * params.limit;

    const baseAnd: Array<Record<string, unknown>> = [
      { tenantId: params.tenantId },
      { userId: params.userId },
    ];
    if (params.activityId) {
      baseAnd.push({ activityId: params.activityId });
    }

    if (params.status === "pending") {
      baseAnd.push({ status: "pending" });
      baseAnd.push({ expiresAt: { [Op.gt]: params.now } });
    } else if (params.status === "expired") {
      baseAnd.push({
        [Op.or]: [
          { status: "expired" },
          {
            [Op.and]: [
              { status: "pending" },
              { expiresAt: { [Op.lte]: params.now } },
            ],
          },
        ],
      });
    } else {
      baseAnd.push({ status: params.status });
    }

    const { rows, count } = await Recommendation.findAndCountAll({
      where: { [Op.and]: baseAnd },
      order: [
        ["generatedAt", "DESC"],
        ["id", "DESC"],
      ],
      limit: params.limit,
      offset,
    });

    return { items: rows, total: count };
  }

  async listActivePendingForUser(
    tenantId: string,
    userId: string,
    now: Date,
    activityId?: string,
  ): Promise<Recommendation[]> {
    return Recommendation.findAll({
      where: {
        tenantId,
        userId,
        status: "pending",
        expiresAt: { [Op.gt]: now },
        ...(activityId ? { activityId } : {}),
      },
      order: [
        ["generatedAt", "DESC"],
        ["id", "DESC"],
      ],
    });
  }

  async findByIdForUser(
    id: string,
    tenantId: string,
    userId: string,
    transaction?: Transaction,
  ): Promise<Recommendation | null> {
    return Recommendation.findOne({
      where: { id, tenantId, userId },
      transaction,
    });
  }

  async dismissForUser(
    id: string,
    tenantId: string,
    userId: string,
    now: Date,
  ): Promise<DismissResult> {
    return sequelize.transaction(async (transaction) => {
      const rec = await Recommendation.findOne({
        where: { id, tenantId, userId },
        lock: transaction.LOCK.UPDATE,
        transaction,
      });

      if (!rec) {
        throw AppError.notFound("Recommendation not found", "NOT_FOUND");
      }

      if (rec.status === "dismissed") {
        return { recommendation: rec, alreadyDismissed: true };
      }

      if (rec.status === "pending" && rec.expiresAt <= now) {
        await rec.update({ status: "expired" }, { transaction });
        throw AppError.conflict(
          "Recommendation has expired",
          "RECOMMENDATION_EXPIRED",
        );
      }

      if (rec.status !== "pending") {
        throw AppError.conflict(
          `Cannot dismiss recommendation with status '${rec.status}'`,
          "INVALID_RECOMMENDATION_STATE",
        );
      }

      await rec.update(
        {
          status: "dismissed",
          respondedAt: now,
        },
        { transaction },
      );

      return { recommendation: rec, alreadyDismissed: false };
    });
  }

  async saveActivityRecommendations(params: {
    tenantId: string;
    userId: string;
    activityId: string;
    candidates: RecommendationCandidate[];
    now: Date;
    expiresAt: Date;
  }): Promise<void> {
    const { tenantId, userId, activityId, candidates, now, expiresAt } = params;

    await sequelize.transaction(async (transaction) => {
      // 1. Lazily mark expired pending rows for this activity
      await Recommendation.update(
        { status: "expired" },
        {
          where: {
            tenantId,
            userId,
            activityId,
            status: "pending",
            expiresAt: { [Op.lte]: now },
          },
          transaction,
        },
      );

      // 2. Load active pending rows and dismissed rows to honor dismissal hash suppression
      const existingPending = await Recommendation.findAll({
        where: {
          tenantId,
          userId,
          activityId,
          status: "pending",
        },
        transaction,
      });

      const dismissedRows = await Recommendation.findAll({
        where: {
          tenantId,
          userId,
          activityId,
          status: "dismissed",
        },
        attributes: ["type", "contentHash"],
        transaction,
      });

      const dismissedHashesByType = new Map<RecommendationType, Set<string>>();
      for (const row of dismissedRows) {
        const set = dismissedHashesByType.get(row.type) ?? new Set<string>();
        set.add(row.contentHash);
        dismissedHashesByType.set(row.type, set);
      }

      const pendingByType = new Map<RecommendationType, Recommendation>();
      for (const row of existingPending) {
        pendingByType.set(row.type, row);
      }

      const activeCandidateTypes = new Set<RecommendationType>();

      for (const candidate of candidates) {
        const dismissedHashes = dismissedHashesByType.get(candidate.type);
        if (dismissedHashes?.has(candidate.contentHash)) {
          // Dismissed suggestion with identical contentHash stays suppressed
          continue;
        }

        activeCandidateTypes.add(candidate.type);
        const existing = pendingByType.get(candidate.type);

        if (existing) {
          if (existing.contentHash === candidate.contentHash) {
            // Identical pending suggestion already exists; preserve it without churn
            continue;
          }
          await existing.update({ status: "superseded" }, { transaction });
        }

        // Insert inside savepoint to handle concurrent refreshes safely via unique index
        try {
          await sequelize.transaction({ transaction }, async (sp) => {
            await Recommendation.create(
              {
                tenantId,
                userId,
                activityId,
                type: candidate.type,
                status: "pending",
                title: candidate.title,
                reason: candidate.reason,
                confidence: candidate.confidence,
                evidence: candidate.evidence,
                proposedSchedule: candidate.proposedSchedule,
                scheduleSnapshot: candidate.scheduleSnapshot,
                contentHash: candidate.contentHash,
                generatedAt: now,
                expiresAt,
              },
              { transaction: sp },
            );
          });
        } catch (err) {
          if (err instanceof UniqueConstraintError) {
            // Concurrent refresh already inserted a pending row for this (tenantId, userId, activityId, type)
            continue;
          }
          throw err;
        }
      }

      // 3. Supersede existing pending rows whose rules no longer apply
      for (const [type, existing] of pendingByType.entries()) {
        if (!activeCandidateTypes.has(type)) {
          await existing.update({ status: "superseded" }, { transaction });
        }
      }

      // 4. Atomically upsert RecommendationState resetting eventsSinceGeneration
      const stateTable = qualifiedTable("recommendation_states");
      await sequelize.query(
        `INSERT INTO ${stateTable} (id, tenant_id, user_id, activity_id, events_since_generation, last_generated_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, 0, $5, $5, $5)
         ON CONFLICT (tenant_id, user_id, activity_id)
         DO UPDATE SET events_since_generation = 0, last_generated_at = $5, updated_at = $5`,
        {
          bind: [uuidv4(), tenantId, userId, activityId, now],
          type: QueryTypes.INSERT,
          transaction,
        },
      );
    });
  }

  async resetStateAfterEmptyRefresh(
    tenantId: string,
    userId: string,
    activityId: string,
    now: Date,
  ): Promise<void> {
    const stateTable = qualifiedTable("recommendation_states");
    await sequelize.query(
      `INSERT INTO ${stateTable} (id, tenant_id, user_id, activity_id, events_since_generation, last_generated_at, created_at, updated_at)
       VALUES ($1, $2, $3, $4, 0, $5, $5, $5)
       ON CONFLICT (tenant_id, user_id, activity_id)
       DO UPDATE SET events_since_generation = 0, last_generated_at = $5, updated_at = $5`,
      {
        bind: [uuidv4(), tenantId, userId, activityId, now],
        type: QueryTypes.INSERT,
      },
    );
  }

  async claimForApply(
    id: string,
    tenantId: string,
    userId: string,
    now: Date,
    lockCutoff: Date,
  ): Promise<ClaimedRecommendationRow | null> {
    const table = qualifiedTable("recommendations");
    const rows = await sequelize.query<ClaimedRecommendationRow>(
      `UPDATE ${table}
       SET status = 'applying', applying_at = $1, updated_at = $1
       WHERE id = $2
         AND tenant_id = $3
         AND user_id = $4
         AND (
           (status = 'pending' AND expires_at > $1)
           OR (status = 'applying' AND applying_at < $5)
         )
       RETURNING
         id,
         tenant_id AS "tenantId",
         user_id AS "userId",
         activity_id AS "activityId",
         type,
         status,
         title,
         reason,
         confidence,
         evidence,
         proposed_schedule AS "proposedSchedule",
         schedule_snapshot AS "scheduleSnapshot",
         content_hash AS "contentHash",
         generated_at AS "generatedAt",
         expires_at AS "expiresAt",
         responded_at AS "respondedAt",
         applying_at AS "applyingAt",
         applied_at AS "appliedAt"`,
      {
        bind: [now, id, tenantId, userId, lockCutoff],
        type: QueryTypes.SELECT,
      },
    );

    return rows[0] ?? null;
  }

  async markExpiredIfNeeded(
    id: string,
    tenantId: string,
    userId: string,
    now: Date,
  ): Promise<void> {
    await Recommendation.update(
      { status: "expired" },
      {
        where: {
          id,
          tenantId,
          userId,
          status: "pending",
          expiresAt: { [Op.lte]: now },
        },
      },
    );
  }

  async markApplied(
    id: string,
    tenantId: string,
    userId: string,
    now: Date,
  ): Promise<Recommendation | null> {
    await Recommendation.update(
      {
        status: "applied",
        appliedAt: now,
        respondedAt: now,
        applyingAt: null,
      },
      { where: { id, tenantId, userId } },
    );
    return Recommendation.findOne({ where: { id, tenantId, userId } });
  }

  async revertToPending(id: string, tenantId: string, userId: string): Promise<void> {
    await Recommendation.update(
      { status: "pending", applyingAt: null },
      { where: { id, tenantId, userId, status: "applying" } },
    );
  }

  async markSuperseded(id: string, tenantId: string, userId: string): Promise<void> {
    await Recommendation.update(
      { status: "superseded", applyingAt: null },
      { where: { id, tenantId, userId } },
    );
  }
}

export const defaultRecommendationRepository = new RecommendationRepository();
