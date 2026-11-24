import { DataTypes, Model } from "sequelize";
import { sequelize } from "../config/db.js";

export class ChallengeInvite extends Model {}

ChallengeInvite.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    challengeId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    tenantId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    invitedUserId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    invitedByUserId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM("pending", "accepted", "rejected", "revoked"),
      allowNull: false,
      defaultValue: "pending",
    },
    expiresAt: {
      type: DataTypes.DATE,
      allowNull: false,
    },
  },
  {
    sequelize,
    modelName: "ChallengeInvite",
    tableName: "challenge_invites",
    timestamps: true,
    indexes: [
      {
        fields: ["challengeId", "invitedUserId"],
      },
      {
        fields: ["tenantId", "invitedUserId", "status"],
      },
    ],
  }
);

export default ChallengeInvite;
