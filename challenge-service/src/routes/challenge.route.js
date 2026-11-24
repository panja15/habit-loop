import { Router } from "express";
import { ChallengeController } from "../controllers/challenge.controller.js";
import { InviteController } from "../controllers/invite.controller.js";
import { ParticipationController } from "../controllers/participation.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  createChallengeSchema,
  updateChallengeSchema,
  createInviteSchema,
  joinChallengeSchema,
} from "../schema/challenge.schema.js";

const router = Router();

router.use(authenticate);

// Challenge CRUD
router.post("/", validate(createChallengeSchema), ChallengeController.create);
router.get("/", ChallengeController.list);
router.get("/:id", ChallengeController.getById);
router.patch("/:id", validate(updateChallengeSchema), ChallengeController.update);
router.delete("/:id", ChallengeController.cancel);

// Invites under challenge
router.post("/:id/invites", validate(createInviteSchema), InviteController.create);
router.get("/:id/invites", InviteController.listForChallenge);

// Participation under challenge
router.post("/:id/join", validate(joinChallengeSchema), ParticipationController.join);
router.post("/:id/leave", ParticipationController.leave);
router.get("/:id/progress", ParticipationController.getProgress);
router.get("/:id/participants", ParticipationController.getParticipants);

export default router;
