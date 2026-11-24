import { beforeAll, afterAll } from "vitest";
import { sequelize, syncDB } from "../src/models/index.js";

beforeAll(async () => {
  // Sync schemas & tables for testing
  await syncDB({ alter: true });
});

afterAll(async () => {
  await sequelize.close();
});
