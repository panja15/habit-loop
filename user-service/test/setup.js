import { beforeAll, afterAll } from "vitest";
import { sequelize } from "../src/models/index.js";

beforeAll(async () => {
  await sequelize.authenticate();
  await sequelize.query("CREATE SCHEMA IF NOT EXISTS test_schema;");
  await sequelize.query("SET search_path TO test_schema, public;");
  await sequelize.sync({ force: true, schema: "test_schema" });
});

afterAll(async () => {
  await sequelize.close();
});
