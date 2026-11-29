import { Sequelize } from "sequelize";

import { config } from "./index.js";
import { logger } from "../utils/logger.js";

const sequelize = new Sequelize(
  config.DB_URL,
  {
    dialect: "postgres",
    schema: config.DB_SCHEMA,
    logging: false,
    dialectOptions: {
      ssl: {
        require: true,
        rejectUnauthorized: false,
      },
    },
    pool: {
      max: 10,
      min: 0,
      acquire: 30000,
      idle: 10000,
    },
  },
);

export const connectDB = async () => {
  try {
    await sequelize.authenticate();
    logger.info({
      statusCode: 200,
      message: `Database connection authenticated successfully`,
    });
    return true;
  } catch (error) {
    logger.error({
      statusCode: 500,
      message: `Database authentication failed: ${error.message}`,
    });
    throw error;
  }
};

export const syncDB = async (options = {}) => {
  try {
    if (config.DB_SCHEMA) {
      await sequelize.createSchema(config.DB_SCHEMA, { logging: false }).catch(() => { });
    }
    await sequelize.sync(options);
    logger.info({
      statusCode: 200,
      message: `Database synced successfully in schema ${config.DB_SCHEMA || "challenge_schema"}`,
    });
    return true;
  } catch (error) {
    logger.error({
      statusCode: 500,
      message: `Database sync failed: ${error.message}`,
    });
    throw error;
  }
};

export { sequelize };
export default sequelize;
