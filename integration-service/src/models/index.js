import sequelize, { connectDB, syncDB } from "../config/db.js";
import IntegrationModel from "./integration.model.js";
import IntegrationLinkModel from "./integration-link.model.js";
import ReceivedEventModel from "./received-event.model.js";
import OutboxEventModel from "./outbox-event.model.js";

const Integration = IntegrationModel(sequelize);
const IntegrationLink = IntegrationLinkModel(sequelize);
const ReceivedEvent = ReceivedEventModel(sequelize);
const OutboxEvent = OutboxEventModel(sequelize);

// Associations
Integration.hasMany(IntegrationLink, {
  foreignKey: "integrationId",
  as: "links",
  onDelete: "CASCADE",
});
IntegrationLink.belongsTo(Integration, {
  foreignKey: "integrationId",
  as: "integration",
});

Integration.hasMany(ReceivedEvent, {
  foreignKey: "integrationId",
  as: "events",
  onDelete: "CASCADE",
});
ReceivedEvent.belongsTo(Integration, {
  foreignKey: "integrationId",
  as: "integration",
});

export {
  sequelize,
  connectDB,
  syncDB,
  Integration,
  IntegrationLink,
  ReceivedEvent,
  OutboxEvent,
};
