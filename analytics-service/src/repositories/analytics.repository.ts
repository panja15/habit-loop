import {
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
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
  activeDays?: number;
}

export interface TimingSummary {
  activityId?: string;
  totalCompleted: number;
  byHour: Record<string, number>;
  byWeekday: Record<string, number>;
  topHours: Array<{ hour: number; completed: number }>;
  topWeekdays: Array<{ weekday: number; completed: number }>;
}

export interface TenantSummary {
  totalCompleted: number;
  totalMissed: number;
  completionRate: number;
  activeDays: number;
  trends: Array<{
    date: string;
    completedCount: number;
    missedCount: number;
  }>;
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

    // 3. Update UTC timing counters (for completed logs) & tenant-day rollup
    if (status === "completed") {
      const occurredDate = occurredAt ? new Date(occurredAt) : new Date();
      const validDate = Number.isNaN(occurredDate.getTime()) ? new Date() : occurredDate;
      const utcHour = String(validDate.getUTCHours()).padStart(2, "0");
      const utcDay = validDate.getUTCDay();
      const isoWeekday = String(utcDay === 0 ? 7 : utcDay);

      await Promise.all([
        docClient.send(
          new UpdateCommand({
            TableName: this.tableName,
            Key: {
              PK: `TENANT#${tenantId}#USER#${userId}`,
              SK: `TIMING#${activityId}#HOUR#${utcHour}`,
            },
            UpdateExpression: "ADD completedCount :one SET lastUpdated = :now",
            ExpressionAttributeValues: {
              ":one": 1,
              ":now": new Date().toISOString(),
            },
          })
        ),
        docClient.send(
          new UpdateCommand({
            TableName: this.tableName,
            Key: {
              PK: `TENANT#${tenantId}#USER#${userId}`,
              SK: `TIMING#${activityId}#DOW#${isoWeekday}`,
            },
            UpdateExpression: "ADD completedCount :one SET lastUpdated = :now",
            ExpressionAttributeValues: {
              ":one": 1,
              ":now": new Date().toISOString(),
            },
          })
        ),
      ]);
    }

    await docClient.send(
      new UpdateCommand({
        TableName: this.tableName,
        Key: {
          PK: `TENANT#${tenantId}#SUMMARY`,
          SK: `DATE#${dateStr}`,
        },
        UpdateExpression: "ADD completedCount :c, missedCount :m SET lastUpdated = :now",
        ExpressionAttributeValues: {
          ":c": status === "completed" ? 1 : 0,
          ":m": status === "missed" ? 1 : 0,
          ":now": new Date().toISOString(),
        },
      })
    );

    // 4. Update Challenge Participant Progress if enrolled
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
  async getUserStreaks(
    tenantId: string,
    userId: string,
    activityId?: string
  ): Promise<UserStreak[]> {
    const skPrefix = activityId ? `STREAK#${activityId}` : "STREAK#";
    const res = await docClient.send(
      new QueryCommand({
        TableName: this.tableName,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :skPrefix)",
        ExpressionAttributeValues: {
          ":pk": `TENANT#${tenantId}#USER#${userId}`,
          ":skPrefix": skPrefix,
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
  async getUserSummary(
    tenantId: string,
    userId: string,
    from?: string,
    to?: string
  ): Promise<UserSummary> {
    const streaks = await this.getUserStreaks(tenantId, userId);
    const activeStreaks = streaks.filter((s) => s.currentStreak > 0).length;

    if (from && to) {
      const trends = await this.getUserTrends(tenantId, userId, { from, to, granularity: "day" });
      let totalCompleted = 0;
      let totalMissed = 0;
      const activeDaySet = new Set<string>();
      for (const t of trends) {
        totalCompleted += t.completedCount;
        totalMissed += t.missedCount;
        if (t.completedCount > 0 || t.missedCount > 0) {
          activeDaySet.add(t.date);
        }
      }
      const totalLogs = totalCompleted + totalMissed;
      const completionRate = totalLogs > 0 ? Math.round((totalCompleted / totalLogs) * 100) : 0;
      return {
        totalCompleted,
        totalMissed,
        completionRate,
        activeStreaks,
        activeDays: activeDaySet.size,
      };
    }

    let totalCompleted = 0;
    let totalMissed = 0;

    for (const s of streaks) {
      totalCompleted += s.totalCompleted;
      totalMissed += s.totalMissed;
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

  // Query: User Trends (Daily or Weekly activity history)
  async getUserTrends(
    tenantId: string,
    userId: string,
    opts?: {
      from?: string;
      to?: string;
      granularity?: "day" | "week";
      activityId?: string;
    }
  ): Promise<DailyTrend[]> {
    const from = opts?.from;
    const to = opts?.to;
    const items: Record<string, unknown>[] = [];
    let lastEvaluatedKey: Record<string, unknown> | undefined;

    do {
      const res = await docClient.send(
        new QueryCommand({
          TableName: this.tableName,
          KeyConditionExpression:
            from && to
              ? "PK = :pk AND SK BETWEEN :skStart AND :skEnd"
              : "PK = :pk AND begins_with(SK, :skPrefix)",
          ExpressionAttributeValues:
            from && to
              ? {
                  ":pk": `TENANT#${tenantId}#USER#${userId}`,
                  ":skStart": `DATE#${from}`,
                  ":skEnd": `DATE#${to}~`,
                }
              : {
                  ":pk": `TENANT#${tenantId}#USER#${userId}`,
                  ":skPrefix": "DATE#",
                },
          ExclusiveStartKey: lastEvaluatedKey,
        })
      );
      if (res.Items) {
        items.push(...res.Items);
      }
      lastEvaluatedKey = res.LastEvaluatedKey;
    } while (lastEvaluatedKey);

    const daily: DailyTrend[] = [];
    for (const item of items) {
      const sk = String(item.SK || "");
      // SK format: DATE#YYYY-MM-DD#ACTIVITY#<activityId>
      const parts = sk.split("#");
      const date = parts[1] || "";
      const actId = parts[3] || "";
      if (opts?.activityId && actId !== opts.activityId) {
        continue;
      }
      daily.push({
        date,
        activityId: actId,
        completedCount: Number(item.completedCount || 0),
        missedCount: Number(item.missedCount || 0),
      });
    }

    daily.sort((a, b) => a.date.localeCompare(b.date));

    if (opts?.granularity === "week") {
      const buckets = new Map<string, DailyTrend>();
      for (const point of daily) {
        const d = new Date(`${point.date}T00:00:00.000Z`);
        if (Number.isNaN(d.getTime())) continue;
        const day = d.getUTCDay();
        const diffToMonday = (day + 6) % 7;
        const monday = new Date(
          Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - diffToMonday)
        );
        const weekKey = monday.toISOString().slice(0, 10);
        const existing = buckets.get(weekKey) ?? {
          date: weekKey,
          activityId: opts.activityId || "all",
          completedCount: 0,
          missedCount: 0,
        };
        existing.completedCount += point.completedCount;
        existing.missedCount += point.missedCount;
        buckets.set(weekKey, existing);
      }
      return [...buckets.values()].sort((a, b) => a.date.localeCompare(b.date));
    }

    return daily;
  }

  // Query: Timing breakdown by UTC hour and ISO weekday
  async getUserTiming(
    tenantId: string,
    userId: string,
    activityId?: string
  ): Promise<TimingSummary> {
    const skPrefix = activityId ? `TIMING#${activityId}#` : "TIMING#";
    const items: Record<string, unknown>[] = [];
    let lastEvaluatedKey: Record<string, unknown> | undefined;

    do {
      const res = await docClient.send(
        new QueryCommand({
          TableName: this.tableName,
          KeyConditionExpression: "PK = :pk AND begins_with(SK, :skPrefix)",
          ExpressionAttributeValues: {
            ":pk": `TENANT#${tenantId}#USER#${userId}`,
            ":skPrefix": skPrefix,
          },
          ExclusiveStartKey: lastEvaluatedKey,
        })
      );
      if (res.Items) {
        items.push(...res.Items);
      }
      lastEvaluatedKey = res.LastEvaluatedKey;
    } while (lastEvaluatedKey);

    const byHour: Record<string, number> = {};
    for (let h = 0; h < 24; h++) byHour[String(h)] = 0;

    const byWeekday: Record<string, number> = {};
    for (let d = 1; d <= 7; d++) byWeekday[String(d)] = 0;

    let totalCompleted = 0;

    for (const item of items) {
      const sk = String(item.SK || "");
      // SK: TIMING#<activityId>#HOUR#<hh> or TIMING#<activityId>#DOW#<1-7>
      const parts = sk.split("#");
      const kind = parts[2];
      const slot = parts[3];
      const count = Number(item.completedCount || 0);
      if (kind === "HOUR" && slot !== undefined) {
        const hourKey = String(Number.parseInt(slot, 10));
        if (hourKey in byHour) {
          byHour[hourKey] += count;
          totalCompleted += count;
        }
      } else if (kind === "DOW" && slot !== undefined) {
        const dowKey = String(Number.parseInt(slot, 10));
        if (dowKey in byWeekday) {
          byWeekday[dowKey] += count;
        }
      }
    }

    const topHours = Object.entries(byHour)
      .map(([h, completed]) => ({ hour: Number(h), completed }))
      .filter((x) => x.completed > 0)
      .sort((a, b) => b.completed - a.completed || a.hour - b.hour)
      .slice(0, 3);

    const topWeekdays = Object.entries(byWeekday)
      .map(([d, completed]) => ({ weekday: Number(d), completed }))
      .filter((x) => x.completed > 0)
      .sort((a, b) => b.completed - a.completed || a.weekday - b.weekday)
      .slice(0, 3);

    return {
      ...(activityId ? { activityId } : {}),
      totalCompleted,
      byHour,
      byWeekday,
      topHours,
      topWeekdays,
    };
  }

  // Query: Tenant-wide summary (admin only)
  async getTenantSummary(
    tenantId: string,
    from: string,
    to: string
  ): Promise<TenantSummary> {
    const items: Record<string, unknown>[] = [];
    let lastEvaluatedKey: Record<string, unknown> | undefined;

    do {
      const res = await docClient.send(
        new QueryCommand({
          TableName: this.tableName,
          KeyConditionExpression: "PK = :pk AND SK BETWEEN :skStart AND :skEnd",
          ExpressionAttributeValues: {
            ":pk": `TENANT#${tenantId}#SUMMARY`,
            ":skStart": `DATE#${from}`,
            ":skEnd": `DATE#${to}~`,
          },
          ExclusiveStartKey: lastEvaluatedKey,
        })
      );
      if (res.Items) {
        items.push(...res.Items);
      }
      lastEvaluatedKey = res.LastEvaluatedKey;
    } while (lastEvaluatedKey);

    let totalCompleted = 0;
    let totalMissed = 0;
    const trends = items
      .map((item) => {
        const date = String(item.SK || "").replace("DATE#", "");
        const completedCount = Number(item.completedCount || 0);
        const missedCount = Number(item.missedCount || 0);
        totalCompleted += completedCount;
        totalMissed += missedCount;
        return { date, completedCount, missedCount };
      })
      .sort((a, b) => a.date.localeCompare(b.date));

    const totalLogs = totalCompleted + totalMissed;
    const completionRate = totalLogs > 0 ? Math.round((totalCompleted / totalLogs) * 100) : 0;
    const activeDays = trends.filter((t) => t.completedCount > 0 || t.missedCount > 0).length;

    return {
      totalCompleted,
      totalMissed,
      completionRate,
      activeDays,
      trends,
    };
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
