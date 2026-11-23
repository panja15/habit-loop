/**
 * ProcessingStateStore interface with two implementations:
 * 1. InMemoryStateStore (for local development, testing, and fallback)
 * 2. DynamoDBStateStore (production AWS adapter using @aws-sdk/lib-dynamodb)
 */

export class InMemoryStateStore {
  constructor() {
    this.store = new Map();
  }

  async getState(eventId) {
    const item = this.store.get(eventId);
    if (!item) return null;
    return { ...item };
  }

  async acquireLease(eventId, ttlSeconds = 120) {
    const now = Math.floor(Date.now() / 1000);
    const existing = this.store.get(eventId);

    if (existing) {
      if (existing.status === "succeeded" || existing.status === "completed") {
        return { acquired: false, reason: "ALREADY_COMPLETED" };
      }
      if (existing.status === "processing" && existing.leaseExpiresAt > now) {
        return { acquired: false, reason: "CURRENTLY_PROCESSING" };
      }
    }

    const state = {
      eventId,
      status: "processing",
      leaseExpiresAt: now + ttlSeconds,
      attempts: (existing?.attempts || 0) + 1,
      updatedAt: new Date().toISOString(),
    };

    this.store.set(eventId, state);
    return { acquired: true, state };
  }

  async markCompleted(eventId, result = {}) {
    const existing = this.store.get(eventId) || { eventId };
    existing.status = "succeeded";
    existing.completedAt = new Date().toISOString();
    existing.result = result;
    existing.updatedAt = new Date().toISOString();
    this.store.set(eventId, existing);
    return existing;
  }

  async markFailed(eventId, errorReason = "") {
    const existing = this.store.get(eventId) || { eventId };
    existing.status = "failed";
    existing.failedAt = new Date().toISOString();
    existing.lastError = errorReason;
    existing.updatedAt = new Date().toISOString();
    this.store.set(eventId, existing);
    return existing;
  }

  clear() {
    this.store.clear();
  }
}

export class DynamoDBStateStore {
  constructor(options = {}) {
    this.tableName =
      options.tableName ||
      process.env.PROCESSING_STATE_TABLE ||
      "integration_event_processing_state";
    this.client = options.client || null;
    this.docClient = options.docClient || null;
  }

  async getDocClient() {
    if (this.docClient) return this.docClient;
    const { DynamoDBClient } = await import("@aws-sdk/client-dynamodb");
    const { DynamoDBDocumentClient } = await import("@aws-sdk/lib-dynamodb");
    this.client = new DynamoDBClient({
      region: process.env.AWS_REGION || "us-east-1",
      endpoint: process.env.DYNAMODB_ENDPOINT || undefined,
    });
    this.docClient = DynamoDBDocumentClient.from(this.client);
    return this.docClient;
  }

  async getState(eventId) {
    const doc = await this.getDocClient();
    const { GetCommand } = await import("@aws-sdk/lib-dynamodb");
    const res = await doc.send(
      new GetCommand({
        TableName: this.tableName,
        Key: { eventId },
      }),
    );
    return res.Item || null;
  }

  async acquireLease(eventId, ttlSeconds = 120) {
    const doc = await this.getDocClient();
    const { PutCommand } = await import("@aws-sdk/lib-dynamodb");
    const now = Math.floor(Date.now() / 1000);
    const leaseExpiresAt = now + ttlSeconds;

    try {
      await doc.send(
        new PutCommand({
          TableName: this.tableName,
          Item: {
            eventId,
            status: "processing",
            leaseExpiresAt,
            updatedAt: new Date().toISOString(),
          },
          ConditionExpression:
            "attribute_not_exists(eventId) OR #status <> :succeeded AND leaseExpiresAt < :now",
          ExpressionAttributeNames: {
            "#status": "status",
          },
          ExpressionAttributeValues: {
            ":succeeded": "succeeded",
            ":now": now,
          },
        }),
      );
      return { acquired: true };
    } catch (err) {
      if (err.name === "ConditionalCheckFailedException") {
        const current = await this.getState(eventId);
        if (current?.status === "succeeded" || current?.status === "completed") {
          return { acquired: false, reason: "ALREADY_COMPLETED" };
        }
        return { acquired: false, reason: "CURRENTLY_PROCESSING" };
      }
      throw err;
    }
  }

  async markCompleted(eventId, result = {}) {
    const doc = await this.getDocClient();
    const { UpdateCommand } = await import("@aws-sdk/lib-dynamodb");
    await doc.send(
      new UpdateCommand({
        TableName: this.tableName,
        Key: { eventId },
        UpdateExpression:
          "SET #status = :succeeded, completedAt = :now, #res = :result, updatedAt = :now",
        ExpressionAttributeNames: {
          "#status": "status",
          "#res": "result",
        },
        ExpressionAttributeValues: {
          ":succeeded": "succeeded",
          ":now": new Date().toISOString(),
          ":result": result,
        },
      }),
    );
  }

  async markFailed(eventId, errorReason = "") {
    const doc = await this.getDocClient();
    const { UpdateCommand } = await import("@aws-sdk/lib-dynamodb");
    await doc.send(
      new UpdateCommand({
        TableName: this.tableName,
        Key: { eventId },
        UpdateExpression:
          "SET #status = :failed, failedAt = :now, lastError = :err, updatedAt = :now",
        ExpressionAttributeNames: {
          "#status": "status",
        },
        ExpressionAttributeValues: {
          ":failed": "failed",
          ":now": new Date().toISOString(),
          ":err": errorReason,
        },
      }),
    );
  }
}

/**
 * Creates the appropriate state store instance based on environment.
 */
export function createStateStore(options = {}) {
  if (options.inMemory || !process.env.USE_DYNAMODB) {
    return new InMemoryStateStore();
  }
  return new DynamoDBStateStore(options);
}
