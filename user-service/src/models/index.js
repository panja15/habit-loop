import sequelize from "../config/db.js";
import UserModel from "./user.model.js";
import TenantModel from "./tenant.model.js";
import MembershipModel from "./membership.model.js";
import RefreshTokenModel from "./refresh-token.model.js";
import TenantInviteModel from "./tenant-invite.model.js";

const User = UserModel(sequelize);
const Tenant = TenantModel(sequelize);
const Membership = MembershipModel(sequelize);
const RefreshToken = RefreshTokenModel(sequelize);
const TenantInvite = TenantInviteModel(sequelize);

// User ↔ Tenant
User.belongsToMany(Tenant, {
  through: Membership,
  foreignKey: "userId",
  otherKey: "tenantId",
  as: "tenants",
});

Tenant.belongsToMany(User, {
  through: Membership,
  foreignKey: "tenantId",
  otherKey: "userId",
  as: "users",
});

// Membership relationships
User.hasMany(Membership, { foreignKey: "userId", as: "memberships" });
Membership.belongsTo(User, { foreignKey: "userId", as: "user" });

Tenant.hasMany(Membership, { foreignKey: "tenantId", as: "memberships" });
Membership.belongsTo(Tenant, { foreignKey: "tenantId", as: "tenant" });

// Tenant invites
Tenant.hasMany(TenantInvite, { foreignKey: "tenantId", as: "invites" });
TenantInvite.belongsTo(Tenant, { foreignKey: "tenantId", as: "tenant" });

// Refresh tokens
User.hasMany(RefreshToken, {
  foreignKey: "userId",
  as: "refreshTokens",
});

RefreshToken.belongsTo(User, {
  foreignKey: "userId",
  as: "user",
});

Tenant.hasMany(RefreshToken, {
  foreignKey: "tenantId",
  as: "refreshTokens",
});

RefreshToken.belongsTo(Tenant, {
  foreignKey: "tenantId",
  as: "tenant",
});

export { sequelize, User, Tenant, Membership, RefreshToken, TenantInvite };
