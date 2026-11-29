import { Op } from "sequelize";
import { Challenge, ChallengeInvite, Participation } from "../models/index.js";
import { AppError } from "../utils/appError.js";
import { serializeChallengeForCaller } from "./policies/challenge.policy.js";

export class ChallengeService {
  static async createChallenge(data, user) {
    const challenge = await Challenge.create({
      tenantId: user.tenantId,
      creatorUserId: user.userId,
      title: data.title,
      description: data.description,
      visibility: data.visibility || "private",
      targetCount: data.targetCount,
      startDate: data.startDate,
      endDate: data.endDate,
      timezone: data.timezone || "UTC",
      status: "active",
    });

    return serializeChallengeForCaller(challenge, user.tenantId, 0);
  }

  static async listChallenges(filters, user) {
    const { scope = "all", status, visibility } = filters;
    const where = {};

    if (scope === "tenant") {
      where.tenantId = user.tenantId;
    } else if (scope === "public") {
      where.visibility = "public";
      where.status = "active";
    } else {
      // default: caller's own tenant OR any public active challenge
      where[Op.or] = [
        { tenantId: user.tenantId },
        { visibility: "public", status: "active" },
      ];
    }

    if (status) {
      where.status = status;
    }
    if (visibility) {
      where.visibility = visibility;
    }

    const challenges = await Challenge.findAll({
      where,
      order: [["createdAt", "DESC"]],
    });

    const results = await Promise.all(
      challenges.map(async (c) => {
        const [participantCount, myParticipation] = await Promise.all([
          Participation.count({
            where: { challengeId: c.id, status: { [Op.ne]: "left" } },
          }),
          Participation.findOne({
            where: { challengeId: c.id, userId: user.userId, status: { [Op.ne]: "left" } },
          }),
        ]);
        const serialized = serializeChallengeForCaller(c, user.tenantId, participantCount);
        if (!serialized) return null;
        return {
          ...serialized,
          isJoined: Boolean(myParticipation),
          currentProgress: myParticipation ? myParticipation.progressCount : 0,
        };
      })
    );

    return results.filter(Boolean);
  }

  static async getChallengeById(id, user) {
    const challenge = await Challenge.findByPk(id);
    if (!challenge) {
      throw new AppError("Challenge not found", 404);
    }

    const [participantCount, myParticipation] = await Promise.all([
      Participation.count({
        where: { challengeId: challenge.id, status: { [Op.ne]: "left" } },
      }),
      Participation.findOne({
        where: { challengeId: challenge.id, userId: user.userId, status: { [Op.ne]: "left" } },
      }),
    ]);

    const serialized = serializeChallengeForCaller(challenge, user.tenantId, participantCount);
    if (!serialized) {
      // Cross-tenant private challenge
      throw new AppError("Challenge not found", 404);
    }

    return {
      ...serialized,
      isJoined: Boolean(myParticipation),
      currentProgress: myParticipation ? myParticipation.progressCount : 0,
    };
  }

  static async updateChallenge(id, data, user) {
    const challenge = await Challenge.findOne({
      where: { id, tenantId: user.tenantId },
    });

    if (!challenge) {
      throw new AppError("Challenge not found", 404);
    }

    // Role guard: Only creator or tenant admin can edit
    if (user.role !== "admin" && challenge.creatorUserId !== user.userId) {
      throw new AppError("Forbidden: only the challenge creator or admin can update", 403);
    }

    if (challenge.status === "cancelled") {
      throw new AppError("Cannot update a cancelled challenge", 409);
    }

    await challenge.update(data);

    const participantCount = await Participation.count({
      where: { challengeId: challenge.id, status: { [Op.ne]: "left" } },
    });

    return serializeChallengeForCaller(challenge, user.tenantId, participantCount);
  }

  static async cancelChallenge(id, user) {
    const challenge = await Challenge.findOne({
      where: { id, tenantId: user.tenantId },
    });

    if (!challenge) {
      throw new AppError("Challenge not found", 404);
    }

    if (user.role !== "admin" && challenge.creatorUserId !== user.userId) {
      throw new AppError("Forbidden: only the challenge creator or admin can cancel", 403);
    }

    await challenge.update({ status: "cancelled" });
    return true;
  }
}
