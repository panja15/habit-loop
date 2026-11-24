import { Challenge, ChallengeInvite } from "../models/index.js";
import { AppError } from "../utils/appError.js";

export class InviteService {
  static async createInvite(challengeId, data, user) {
    const challenge = await Challenge.findOne({
      where: { id: challengeId, tenantId: user.tenantId },
    });

    if (!challenge) {
      throw new AppError("Challenge not found", 404);
    }

    if (challenge.status === "cancelled") {
      throw new AppError("Cannot invite to a cancelled challenge", 409);
    }

    const expiresAt =
      data.expiresAt ||
      new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const invite = await ChallengeInvite.create({
      challengeId: challenge.id,
      tenantId: user.tenantId,
      invitedUserId: data.invitedUserId,
      invitedByUserId: user.userId,
      expiresAt,
      status: "pending",
    });

    return invite;
  }

  static async listInvitesForChallenge(challengeId, user) {
    const challenge = await Challenge.findOne({
      where: { id: challengeId, tenantId: user.tenantId },
    });

    if (!challenge) {
      throw new AppError("Challenge not found", 404);
    }

    return ChallengeInvite.findAll({
      where: { challengeId: challenge.id, tenantId: user.tenantId },
      order: [["createdAt", "DESC"]],
    });
  }

  static async listUserInvites(user) {
    return ChallengeInvite.findAll({
      where: {
        tenantId: user.tenantId,
        invitedUserId: user.userId,
      },
      include: [
        {
          model: Challenge,
          as: "challenge",
          attributes: ["id", "title", "description", "startDate", "endDate"],
        },
      ],
      order: [["createdAt", "DESC"]],
    });
  }

  static async respondToInvite(inviteId, action, user) {
    const invite = await ChallengeInvite.findOne({
      where: {
        id: inviteId,
        tenantId: user.tenantId,
        invitedUserId: user.userId,
      },
    });

    if (!invite) {
      throw new AppError("Invite not found", 404);
    }

    if (invite.status !== "pending") {
      throw new AppError(`Invite has already been ${invite.status}`, 409);
    }

    if (new Date() > new Date(invite.expiresAt)) {
      throw new AppError("Invite has expired", 410);
    }

    if (action === "accept") {
      await invite.update({ status: "accepted" });
    } else if (action === "reject") {
      await invite.update({ status: "rejected" });
    } else {
      throw new AppError("Invalid invite action", 400);
    }

    return invite;
  }

  static async revokeInvite(inviteId, user) {
    const invite = await ChallengeInvite.findOne({
      where: {
        id: inviteId,
        tenantId: user.tenantId,
      },
    });

    if (!invite) {
      throw new AppError("Invite not found", 404);
    }

    const challenge = await Challenge.findByPk(invite.challengeId);
    if (!challenge || (challenge.creatorUserId !== user.userId && user.role !== "admin")) {
      throw new AppError("Forbidden: only the inviter, challenge creator, or admin can revoke", 403);
    }

    await invite.update({ status: "revoked" });
    return invite;
  }
}
