import { beforeAll, afterAll } from "vitest";
import { sequelize } from "../src/models/index.js";

beforeAll(async () => {
  await sequelize.authenticate();
  await sequelize.query("CREATE SCHEMA IF NOT EXISTS integration_test_schema;");
  await sequelize.query("SET search_path TO integration_test_schema, public;");
  await sequelize.sync({ force: true, schema: "integration_test_schema" });
});

afterAll(async () => {
  try {
    await sequelize.close();
  } catch (err) {
    // ignore
  }
});
