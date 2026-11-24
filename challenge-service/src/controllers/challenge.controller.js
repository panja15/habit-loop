import { ChallengeService } from "../services/challenge.service.js";

export class ChallengeController {
  static async create(req, res, next) {
    try {
      const challenge = await ChallengeService.createChallenge(req.body, req.user);
      res.status(201).json({ status: "success", data: { challenge } });
    } catch (err) {
      next(err);
    }
  }

  static async list(req, res, next) {
    try {
      const challenges = await ChallengeService.listChallenges(req.query, req.user);
      res.status(200).json({ status: "success", data: { challenges } });
    } catch (err) {
      next(err);
    }
  }

  static async getById(req, res, next) {
    try {
      const challenge = await ChallengeService.getChallengeById(req.params.id, req.user);
      res.status(200).json({ status: "success", data: { challenge } });
    } catch (err) {
      next(err);
    }
  }

  static async update(req, res, next) {
    try {
      const challenge = await ChallengeService.updateChallenge(req.params.id, req.body, req.user);
      res.status(200).json({ status: "success", data: { challenge } });
    } catch (err) {
      next(err);
    }
  }

  static async cancel(req, res, next) {
    try {
      await ChallengeService.cancelChallenge(req.params.id, req.user);
      res.status(200).json({ status: "success", message: "Challenge cancelled successfully" });
    } catch (err) {
      next(err);
    }
  }
}
