import { ParticipationService } from "../services/participation.service.js";

export class ParticipationController {
  static async join(req, res, next) {
    try {
      const authToken = req.headers.authorization;
      const participation = await ParticipationService.joinChallenge(
        req.params.id,
        req.body.activityId,
        req.user,
        authToken
      );
      console.log(req.body)
      res.status(201).json({ status: "success", data: { participation } });
    } catch (err) {
      next(err);
    }
  }

  static async leave(req, res, next) {
    try {
      await ParticipationService.leaveChallenge(req.params.id, req.user);
      res.status(200).json({ status: "success", message: "Successfully left challenge" });
    } catch (err) {
      next(err);
    }
  }

  static async getProgress(req, res, next) {
    try {
      const progress = await ParticipationService.getProgress(req.params.id, req.user);
      res.status(200).json({ status: "success", data: { progress } });
    } catch (err) {
      next(err);
    }
  }

  static async getParticipants(req, res, next) {
    try {
      const participants = await ParticipationService.getParticipantsLeaderboard(
        req.params.id,
        req.user
      );
      res.status(200).json({ status: "success", data: { participants } });
    } catch (err) {
      next(err);
    }
  }
}
