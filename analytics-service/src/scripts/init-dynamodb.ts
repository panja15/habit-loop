import {
  CreateTableCommand,
  DescribeTableCommand,
  ResourceNotFoundException,
} from "@aws-sdk/client-dynamodb";
import { rawDynamoClient } from "../config/dynamodb.js";
import { config } from "../config/index.js";
import { logger } from "../utils/logger.js";

export const ensureAnalyticsTable = async (): Promise<void> => {
  const tableName = config.DYNAMODB_TABLE_NAME;

  try {
    await rawDynamoClient.send(
      new DescribeTableCommand({
        TableName: tableName,
      })
    );
    logger.info({ message: `[DynamoDB] Table '${tableName}' already exists.` });
  } catch (err: any) {
    if (err instanceof ResourceNotFoundException || err.name === "ResourceNotFoundException") {
      logger.info({ message: `[DynamoDB] Creating table '${tableName}'...` });
      await rawDynamoClient.send(
        new CreateTableCommand({
          TableName: tableName,
          KeySchema: [
            { AttributeName: "PK", KeyType: "HASH" },
            { AttributeName: "SK", KeyType: "RANGE" },
          ],
          AttributeDefinitions: [
            { AttributeName: "PK", AttributeType: "S" },
            { AttributeName: "SK", AttributeType: "S" },
          ],
          BillingMode: "PAY_PER_REQUEST",
        })
      );
      logger.info({ message: `[DynamoDB] Table '${tableName}' created successfully.` });
    } else {
      logger.error({
        message: `[DynamoDB] Error checking/creating table '${tableName}'`,
        error: err.message,
      });
      throw err;
    }
  }
};

// Allow running directly: npx tsx src/scripts/init-dynamodb.ts
if (process.argv[1]?.endsWith("init-dynamodb.ts")) {
  ensureAnalyticsTable()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
