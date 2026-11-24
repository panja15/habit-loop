import { InviteService } from "../services/invite.service.js";

export class InviteController {
  static async create(req, res, next) {
    try {
      const invite = await InviteService.createInvite(req.params.id, req.body, req.user);
      res.status(201).json({ status: "success", data: { invite } });
    } catch (err) {
      next(err);
    }
  }

  static async listForChallenge(req, res, next) {
    try {
      const invites = await InviteService.listInvitesForChallenge(req.params.id, req.user);
      res.status(200).json({ status: "success", data: { invites } });
    } catch (err) {
      next(err);
    }
  }

  static async listUserInvites(req, res, next) {
    try {
      const invites = await InviteService.listUserInvites(req.user);
      res.status(200).json({ status: "success", data: { invites } });
    } catch (err) {
      next(err);
    }
  }

  static async accept(req, res, next) {
    try {
      const invite = await InviteService.respondToInvite(req.params.id, "accept", req.user);
      res.status(200).json({ status: "success", data: { invite } });
    } catch (err) {
      next(err);
    }
  }

  static async reject(req, res, next) {
    try {
      const invite = await InviteService.respondToInvite(req.params.id, "reject", req.user);
      res.status(200).json({ status: "success", data: { invite } });
    } catch (err) {
      next(err);
    }
  }

  static async revoke(req, res, next) {
    try {
      const invite = await InviteService.revokeInvite(req.params.id, req.user);
      res.status(200).json({ status: "success", data: { invite } });
    } catch (err) {
      next(err);
    }
  }
}
