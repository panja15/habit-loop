import { Router } from "express";
import { InviteController } from "../controllers/invite.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";

const router = Router();

router.use(authenticate);

router.get("/my-invites", InviteController.listUserInvites);
router.post("/:id/accept", InviteController.accept);
router.post("/:id/reject", InviteController.reject);
router.delete("/:id", InviteController.revoke);

export default router;
