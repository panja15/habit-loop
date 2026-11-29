import { DataTypes } from "sequelize";

const TenantInviteModel = (sequelize) =>
  sequelize.define(
    "TenantInvite",
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      tenantId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "tenant_id",
      },
      email: {
        type: DataTypes.STRING(255),
        allowNull: false,
        set(value) {
          this.setDataValue("email", value.trim().toLowerCase());
        },
        validate: { isEmail: true },
      },
      role: {
        type: DataTypes.ENUM("admin", "member"),
        allowNull: false,
        defaultValue: "member",
      },
      tokenHash: {
        type: DataTypes.STRING(64),
        allowNull: false,
        unique: true,
        field: "token_hash",
      },
      invitedBy: {
        type: DataTypes.UUID,
        allowNull: false,
        field: "invited_by",
      },
      expiresAt: {
        type: DataTypes.DATE,
        allowNull: false,
        field: "expires_at",
      },
      acceptedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: "accepted_at",
      },
      revokedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: "revoked_at",
      },
    },
    {
      tableName: "tenant_invites",
      timestamps: true,
      underscored: true,
      indexes: [
        {
          fields: ["tenant_id", "email"],
        },
      ],
    },
  );

export default TenantInviteModel;
