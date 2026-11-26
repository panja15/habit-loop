import {
  GetCommand,
  PutCommand,
  QueryCommand,
} from "@aws-sdk/lib-dynamodb";
import { docClient } from "../config/dynamodb.js";
import { config } from "../config/index.js";

export interface ActivityLoggedPayload {
  eventId: string;
  eventType: string;
  schemaVersion: string;
  tenantId: string;
  userId: string;
  activityId: string;
  logId: string;
  status: "completed" | "missed";
  occurredAt: string;
  source?: string;
}

export interface ChallengeJoinedPayload {
  eventId: string;
  eventType: string;
  schemaVersion: string;
  tenantId: string;
  challengeId: string;
  userId: string;
  activityId: string;
  joinedAt: string;
}

export interface UserSummary {
  totalCompleted: number;
  totalMissed: number;
  completionRate: number;
  activeStreaks: number;
}

export interface UserStreak {
  activityId: string;
  currentStreak: number;
  longestStreak: number;
  lastLoggedDate: string;
  totalCompleted: number;
  totalMissed: number;
}

export interface DailyTrend {
  date: string;
  activityId: string;
  completedCount: number;
  missedCount: number;
}

export interface ChallengeLeaderboardItem {
  userId: string;
  completedDays: number;
  joinedAt: string;
  lastActivityDate?: string;
}

export class AnalyticsRepository {
  private tableName = config.DYNAMODB_TABLE_NAME;

  // Idempotency check: returns true if already processed
  async isEventProcessed(tenantId: string, eventId: string): Promise<boolean> {
    const res = await docClient.send(
      new GetCommand({
        TableName: this.tableName,
        Key: {
          PK: `TENANT#${tenantId}#EVENT#${eventId}`,
          SK: "PROCESSED",
        },
      })
    );
    return Boolean(res.Item);
  }

  // Mark event as processed (atomic condition check or simple put)
  async markEventProcessed(
    tenantId: string,
    eventId: string,
    eventType: string
  ): Promise<void> {
    const ttl = Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60; // 30 days
    await docClient.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          PK: `TENANT#${tenantId}#EVENT#${eventId}`,
          SK: "PROCESSED",
          eventType,
          processedAt: new Date().toISOString(),
          ttl,
        },
      })
    );
  }

  // Record Activity Logged: updates daily aggregate & streak
  async recordActivityLogged(event: ActivityLoggedPayload): Promise<void> {
    const { tenantId, userId, activityId, status, occurredAt } = event;
    const dateStr = occurredAt ? occurredAt.slice(0, 10) : new Date().toISOString().slice(0, 10);

    // 1. Fetch or create Daily Aggregate
    const dailyKey = {
      PK: `TENANT#${tenantId}#USER#${userId}`,
      SK: `DATE#${dateStr}#ACTIVITY#${activityId}`,
    };

    const existingDaily = await docClient.send(
      new GetCommand({
        TableName: this.tableName,
        Key: dailyKey,
      })
    );

    const prevCompleted = (existingDaily.Item?.completedCount as number) || 0;
    const prevMissed = (existingDaily.Item?.missedCount as number) || 0;

    const newCompleted = status === "completed" ? prevCompleted + 1 : prevCompleted;
    const newMissed = status === "missed" ? prevMissed + 1 : prevMissed;

    await docClient.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          ...dailyKey,
          completedCount: newCompleted,
          missedCount: newMissed,
          lastUpdated: new Date().toISOString(),
        },
      })
    );

    // 2. Fetch or update Streak & Overall Stats
    const streakKey = {
      PK: `TENANT#${tenantId}#USER#${userId}`,
      SK: `STREAK#${activityId}`,
    };

    const existingStreak = await docClient.send(
      new GetCommand({
        TableName: this.tableName,
        Key: streakKey,
      })
    );

    let currentStreak = (existingStreak.Item?.currentStreak as number) || 0;
    let longestStreak = (existingStreak.Item?.longestStreak as number) || 0;
    const totalCompleted = ((existingStreak.Item?.totalCompleted as number) || 0) + (status === "completed" ? 1 : 0);
    const totalMissed = ((existingStreak.Item?.totalMissed as number) || 0) + (status === "missed" ? 1 : 0);
    const lastDate = (existingStreak.Item?.lastLoggedDate as string) || "";

    if (status === "completed") {
      if (!lastDate) {
        currentStreak = 1;
      } else {
        const lastDateObj = new Date(lastDate);
        const currentDateObj = new Date(dateStr);
        const diffDays = Math.round(
          (currentDateObj.getTime() - lastDateObj.getTime()) / (1000 * 60 * 60 * 24)
        );

        if (diffDays === 1) {
          currentStreak += 1;
        } else if (diffDays === 0) {
          // Same day completion; streak remains same count
        } else if (diffDays > 1) {
          currentStreak = 1; // streak reset
        }
      }

      if (currentStreak > longestStreak) {
        longestStreak = currentStreak;
      }
    } else if (status === "missed") {
      currentStreak = 0; // reset streak on missed
    }

    await docClient.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          ...streakKey,
          currentStreak,
          longestStreak,
          lastLoggedDate: dateStr,
          totalCompleted,
          totalMissed,
          lastUpdated: new Date().toISOString(),
        },
      })
    );

    // 3. Update Challenge Participant Progress if enrolled
    // Find challenges for this tenant & user where activity matches
    await this.updateChallengeProgressForActivity(tenantId, userId, activityId, dateStr, status);
  }

  // Record Challenge Joined
  async recordChallengeJoined(event: ChallengeJoinedPayload): Promise<void> {
    const { tenantId, challengeId, userId, activityId, joinedAt } = event;

    const key = {
      PK: `TENANT#${tenantId}#CHALLENGE#${challengeId}`,
      SK: `USER#${userId}`,
    };

    await docClient.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          ...key,
          activityId,
          completedDays: 0,
          joinedAt: joinedAt || new Date().toISOString(),
          lastActivityDate: null,
        },
      })
    );

    // Also index reverse mapping for user challenge lookup
    await docClient.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          PK: `TENANT#${tenantId}#USER#${userId}`,
          SK: `CHALLENGE#${challengeId}`,
          activityId,
          joinedAt: joinedAt || new Date().toISOString(),
        },
      })
    );
  }

  private async updateChallengeProgressForActivity(
    tenantId: string,
    userId: string,
    activityId: string,
    dateStr: string,
    status: "completed" | "missed"
  ): Promise<void> {
    if (status !== "completed") return;

    // Query challenges the user has joined
    const userChallenges = await docClient.send(
      new QueryCommand({
        TableName: this.tableName,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :skPrefix)",
        ExpressionAttributeValues: {
          ":pk": `TENANT#${tenantId}#USER#${userId}`,
          ":skPrefix": "CHALLENGE#",
        },
      })
    );

    if (!userChallenges.Items) return;

    for (const item of userChallenges.Items) {
      if (item.activityId === activityId) {
        const challengeId = item.SK.replace("CHALLENGE#", "");
        const challengeKey = {
          PK: `TENANT#${tenantId}#CHALLENGE#${challengeId}`,
          SK: `USER#${userId}`,
        };

        const participant = await docClient.send(
          new GetCommand({
            TableName: this.tableName,
            Key: challengeKey,
          })
        );

        if (participant.Item && participant.Item.lastActivityDate !== dateStr) {
          const completedDays = ((participant.Item.completedDays as number) || 0) + 1;
          await docClient.send(
            new PutCommand({
              TableName: this.tableName,
              Item: {
                ...participant.Item,
                completedDays,
                lastActivityDate: dateStr,
                lastUpdated: new Date().toISOString(),
              },
            })
          );
        }
      }
    }
  }

  // Query: User Streaks
  async getUserStreaks(tenantId: string, userId: string): Promise<UserStreak[]> {
    const res = await docClient.send(
      new QueryCommand({
        TableName: this.tableName,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :skPrefix)",
        ExpressionAttributeValues: {
          ":pk": `TENANT#${tenantId}#USER#${userId}`,
          ":skPrefix": "STREAK#",
        },
      })
    );

    return (res.Items || []).map((item) => ({
      activityId: item.SK.replace("STREAK#", ""),
      currentStreak: item.currentStreak || 0,
      longestStreak: item.longestStreak || 0,
      lastLoggedDate: item.lastLoggedDate || "",
      totalCompleted: item.totalCompleted || 0,
      totalMissed: item.totalMissed || 0,
    }));
  }

  // Query: User Summary
  async getUserSummary(tenantId: string, userId: string): Promise<UserSummary> {
    const streaks = await this.getUserStreaks(tenantId, userId);
    let totalCompleted = 0;
    let totalMissed = 0;
    let activeStreaks = 0;

    for (const s of streaks) {
      totalCompleted += s.totalCompleted;
      totalMissed += s.totalMissed;
      if (s.currentStreak > 0) activeStreaks++;
    }

    const totalLogs = totalCompleted + totalMissed;
    const completionRate = totalLogs > 0 ? Math.round((totalCompleted / totalLogs) * 100) : 0;

    return {
      totalCompleted,
      totalMissed,
      completionRate,
      activeStreaks,
    };
  }

  // Query: User Trends (Daily activity history)
  async getUserTrends(tenantId: string, userId: string): Promise<DailyTrend[]> {
    const res = await docClient.send(
      new QueryCommand({
        TableName: this.tableName,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :skPrefix)",
        ExpressionAttributeValues: {
          ":pk": `TENANT#${tenantId}#USER#${userId}`,
          ":skPrefix": "DATE#",
        },
      })
    );

    return (res.Items || []).map((item) => {
      // SK format: DATE#YYYY-MM-DD#ACTIVITY#<activityId>
      const parts = item.SK.split("#");
      return {
        date: parts[1] || "",
        activityId: parts[3] || "",
        completedCount: item.completedCount || 0,
        missedCount: item.missedCount || 0,
      };
    });
  }

  // Query: Challenge Leaderboard
  async getChallengeLeaderboard(
    tenantId: string,
    challengeId: string
  ): Promise<ChallengeLeaderboardItem[]> {
    const res = await docClient.send(
      new QueryCommand({
        TableName: this.tableName,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :skPrefix)",
        ExpressionAttributeValues: {
          ":pk": `TENANT#${tenantId}#CHALLENGE#${challengeId}`,
          ":skPrefix": "USER#",
        },
      })
    );

    const items: ChallengeLeaderboardItem[] = (res.Items || []).map((item) => ({
      userId: item.SK.replace("USER#", ""),
      completedDays: item.completedDays || 0,
      joinedAt: item.joinedAt,
      lastActivityDate: item.lastActivityDate,
    }));

    // Rank by completedDays descending
    return items.sort((a, b) => b.completedDays - a.completedDays);
  }
}

export const analyticsRepository = new AnalyticsRepository();
