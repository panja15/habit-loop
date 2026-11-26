import { Sequelize, type Options, type SyncOptions } from "sequelize";
import { config } from "./index.js";
import { logger } from "../utils/logger.js";

const commonOptions: Options = {
  dialect: "postgres",
  logging: false,
  schema: config.DB_SCHEMA,
  define: {
    schema: config.DB_SCHEMA,
  },
  ...(config.DB_SSL
    ? {
        dialectOptions: {
          ssl: {
            require: false,
            rejectUnauthorized: false,
          },
        },
      }
    : {}),
  pool: {
    max: 10,
    min: 0,
    acquire: 30000,
    idle: 10000,
  },
};

export const sequelize: Sequelize = config.DB_URL
  ? new Sequelize(config.DB_URL, commonOptions)
  : new Sequelize(
      config.DB_NAME,
      config.DB_USER,
      config.DB_PASSWORD,
      {
        host: config.DB_HOST,
        port: config.DB_PORT,
        ...commonOptions,
      },
    );

export const connectDB = async (): Promise<boolean> => {
  try {
    await sequelize.authenticate();
    logger.info({
      statusCode: 200,
      message: "Database connection authenticated successfully",
    });
    return true;
  } catch (error) {
    logger.error({
      statusCode: 500,
      message: `Database authentication failed: ${error instanceof Error ? error.message : String(error)}`,
    });
    throw error;
  }
};

export const ensurePartialIndexes = async (): Promise<void> => {
  const qualifiedTable = config.DB_SCHEMA
    ? `"${config.DB_SCHEMA}"."recommendations"`
    : `"recommendations"`;

  await sequelize.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS recommendations_pending_unique_idx
    ON ${qualifiedTable} (tenant_id, user_id, activity_id, type)
    WHERE status = 'pending';
  `);
};

export const syncDB = async (options: SyncOptions = {}): Promise<boolean> => {
  try {
    if (config.DB_SCHEMA) {
      await sequelize.query(
        `CREATE SCHEMA IF NOT EXISTS "${config.DB_SCHEMA}";`,
      );
    }
    await sequelize.sync(options);
    await ensurePartialIndexes();
    logger.info({
      statusCode: 200,
      message: `Database models synchronized successfully in schema ${config.DB_SCHEMA || "public"}`,
    });
    return true;
  } catch (error) {
    logger.error({
      statusCode: 500,
      message: `Database synchronization failed: ${error instanceof Error ? error.message : String(error)}`,
    });
    throw error;
  }
};

export const checkDBHealth = async (): Promise<"up" | "down"> => {
  try {
    await sequelize.authenticate();
    return "up";
  } catch {
    return "down";
  }
};

export default sequelize;
