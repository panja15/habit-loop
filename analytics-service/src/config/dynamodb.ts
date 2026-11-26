import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { config } from "./index.js";

const clientConfig: any = {
  region: config.DYNAMODB_REGION,
};

if (config.DYNAMODB_ENDPOINT) {
  clientConfig.endpoint = config.DYNAMODB_ENDPOINT;
  clientConfig.credentials = {
    accessKeyId: config.AWS_ACCESS_KEY_ID,
    secretAccessKey: config.AWS_SECRET_ACCESS_KEY,
  };
}

export const rawDynamoClient = new DynamoDBClient(clientConfig);

export const docClient = DynamoDBDocumentClient.from(rawDynamoClient, {
  marshallOptions: {
    removeUndefinedValues: true,
    convertClassInstanceToMap: true,
  },
  unmarshallOptions: {
    wrapNumbers: false,
  },
});
