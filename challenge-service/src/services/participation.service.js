import { Op } from "sequelize";
import { sequelize, Challenge, Participation, OutboxEvent } from "../models/index.js";
import { AppError } from "../utils/appError.js";
import { ActivityApiClient } from "./activityApi.js";

export class ParticipationService {
  static async joinChallenge(challengeId, activityId, user, authToken) {
    const challenge = await Challenge.findByPk(challengeId);
    if (!challenge) {
      throw new AppError("Challenge not found", 404);
    }

    if (challenge.status === "cancelled") {
      throw new AppError("Cannot join a cancelled challenge", 409);
    }

    // Tenant check: Private challenge must belong to caller's tenant
    if (challenge.visibility === "private" && challenge.tenantId !== user.tenantId) {
      throw new AppError("Challenge not found", 404);
    }

    // Verify activity ownership and validity in Activity Service
    await ActivityApiClient.verifyActivity(activityId, authToken);

    // Existing participation check
    const existing = await Participation.findOne({
      where: {
        challengeId,
        userId: user.userId,
      },
    });

    if (existing && existing.status !== "left") {
      throw new AppError("User is already participating in this challenge", 409);
    }

    const t = await sequelize.transaction();

    try {
      let participation;
      if (existing && existing.status === "left") {
        participation = await existing.update(
          {
            activityId,
            status: "active",
            joinedAt: new Date(),
          },
          { transaction: t }
        );
      } else {
        participation = await Participation.create(
          {
            challengeId: challenge.id,
            tenantId: user.tenantId, // Scoped to participant's tenant
            challengeTenantId: challenge.tenantId,
            userId: user.userId,
            activityId,
            progressCount: 0,
            status: "active",
            joinedAt: new Date(),
          },
          { transaction: t }
        );
      }

      // Outbox pattern: Publish ChallengeJoined transactionally
      await OutboxEvent.create(
        {
          aggregateType: "Challenge",
          aggregateId: challenge.id,
          eventType: "ChallengeJoined",
          payload: {
            challengeId: challenge.id,
            tenantId: user.tenantId,
            userId: user.userId,
            activityId,
            joinedAt: participation.joinedAt,
          },
          status: "pending",
        },
        { transaction: t }
      );

      await t.commit();
      return participation;
    } catch (err) {
      await t.rollback();
      throw err;
    }
  }

  static async leaveChallenge(challengeId, user) {
    const participation = await Participation.findOne({
      where: {
        challengeId,
        userId: user.userId,
        status: { [Op.ne]: "left" },
      },
    });

    if (!participation) {
      throw new AppError("You are not an active participant in this challenge", 404);
    }

    await participation.update({ status: "left" });
    return true;
  }

  static async getProgress(challengeId, user) {
    const participation = await Participation.findOne({
      where: {
        challengeId,
        userId: user.userId,
      },
      include: [
        {
          model: Challenge,
          as: "challenge",
          attributes: ["id", "title", "targetCount", "startDate", "endDate"],
        },
      ],
    });

    if (!participation) {
      throw new AppError("Participation not found for this challenge", 404);
    }

    return participation;
  }

  static async getParticipantsLeaderboard(challengeId, user) {
    const challenge = await Challenge.findByPk(challengeId);
    if (!challenge) {
      throw new AppError("Challenge not found", 404);
    }

    if (challenge.visibility === "private" && challenge.tenantId !== user.tenantId) {
      throw new AppError("Challenge not found", 404);
    }

    // Strictly scoped to caller's own tenantId to preserve tenant isolation
    const participants = await Participation.findAll({
      where: {
        challengeId,
        tenantId: user.tenantId,
        status: { [Op.ne]: "left" },
      },
      order: [
        ["progressCount", "DESC"],
        ["joinedAt", "ASC"],
      ],
      attributes: [
        "id",
        "userId",
        "progressCount",
        "status",
        "joinedAt",
        "completedAt",
      ],
    });

    return participants;
  }
}
