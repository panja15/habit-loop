import { sequelize, connectDB, syncDB } from "../config/db.js";
import Challenge from "./challenge.model.js";
import ChallengeInvite from "./challenge-invite.model.js";
import Participation from "./participation.model.js";
import ProcessedEvent from "./processed-event.model.js";
import OutboxEvent from "./outbox-event.model.js";

Challenge.hasMany(ChallengeInvite, {
  foreignKey: "challengeId",
  as: "invites",
  onDelete: "CASCADE",
});
ChallengeInvite.belongsTo(Challenge, {
  foreignKey: "challengeId",
  as: "challenge",
});

Challenge.hasMany(Participation, {
  foreignKey: "challengeId",
  as: "participations",
  onDelete: "CASCADE",
});
Participation.belongsTo(Challenge, {
  foreignKey: "challengeId",
  as: "challenge",
});

export {
  sequelize,
  connectDB,
  syncDB,
  Challenge,
  ChallengeInvite,
  Participation,
  ProcessedEvent,
  OutboxEvent,
};
