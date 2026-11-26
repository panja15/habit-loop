import type {
  ProposedSchedule,
  RecommendationConfidence,
  RecommendationType,
  ScheduleSnapshot,
} from "../../models/recommendation.model.js";
import type {
  ActivityItemDto,
  AnalyticsTimingDto,
  AnalyticsTrendsDto,
} from "../../schema/upstream.schema.js";
import {
  applyProposedSchedule,
  circularHourDistance,
  computeContentHash,
  convertUtcHourToTimezone,
  schedulesEqual,
  todayUtcDateString,
  toScheduleSnapshot,
} from "./scheduleHelpers.js";

export interface RuleThresholds {
  minCompletions: number;
  timingMinShare: number;
  timingMinDiffHours: number;
  lowRate: number;
  reducedDays: number;
  minRecentLogs: number;
}

export interface RuleEngineInput {
  activity: ActivityItemDto;
  timing: AnalyticsTimingDto;
  trends: AnalyticsTrendsDto;
  now: Date;
  thresholds: RuleThresholds;
}

export interface RecommendationCandidate {
  type: RecommendationType;
  title: string;
  reason: string;
  confidence: RecommendationConfidence;
  evidence: Record<string, unknown>;
  proposedSchedule: ProposedSchedule;
  scheduleSnapshot: ScheduleSnapshot;
  contentHash: string;
}

export type ActivityEvaluationResult =
  | {
      status: "skipped";
      activityId: string;
      skipReason: "archived" | "no_schedule" | "schedule_ended";
      candidates: [];
    }
  | {
      status: "insufficient_data";
      activityId: string;
      totalCompletions: number;
      completionsNeeded: number;
      candidates: [];
    }
  | {
      status: "evaluated";
      activityId: string;
      totalCompletions: number;
      candidates: RecommendationCandidate[];
    };

function getTotalTimingCompletions(timing: AnalyticsTimingDto): number {
  const hourSum = Object.values(timing.byHour).reduce((sum, count) => sum + count, 0);
  return timing.totalCompleted > 0 ? timing.totalCompleted : hourSum;
}

function evaluateTimingShift(
  snapshot: ScheduleSnapshot,
  timing: AnalyticsTimingDto,
  totalCompletions: number,
  now: Date,
  thresholds: RuleThresholds,
): RecommendationCandidate | null {
  let topUtcHour = 0;
  let topHourCount = -1;

  for (let h = 0; h < 24; h += 1) {
    const count = timing.byHour[h] ?? 0;
    if (count > topHourCount) {
      topHourCount = count;
      topUtcHour = h;
    }
  }

  if (topHourCount <= 0 || totalCompletions <= 0) {
    return null;
  }

  const share = topHourCount / totalCompletions;
  if (share < thresholds.timingMinShare) {
    return null;
  }

  const effectiveTimezone = snapshot.timezone ?? "UTC";
  let convertedHour: number;
  try {
    convertedHour = convertUtcHourToTimezone(topUtcHour, effectiveTimezone, now);
  } catch {
    return null;
  }

  if (snapshot.timeOfDay) {
    const scheduledHour = Number.parseInt(snapshot.timeOfDay.slice(0, 2), 10);
    const distance = circularHourDistance(convertedHour, scheduledHour);
    if (distance < thresholds.timingMinDiffHours) {
      return null;
    }
  }

  const proposedTimeOfDay = `${String(convertedHour).padStart(2, "0")}:00`;
  const proposedSchedule: ProposedSchedule = {
    timeOfDay: proposedTimeOfDay,
    ...(snapshot.timezone ? {} : { timezone: effectiveTimezone }),
  };

  const merged = applyProposedSchedule(snapshot, proposedSchedule);
  if (schedulesEqual(snapshot, merged)) {
    return null;
  }

  const confidence: RecommendationConfidence =
    share >= 0.5 ? "high" : share >= 0.4 ? "medium" : "low";

  const sharePct = Math.round(share * 100);
  const reason = snapshot.timeOfDay
    ? `You complete ${sharePct}% of logs around ${proposedTimeOfDay} (${effectiveTimezone}), rather than your scheduled ${snapshot.timeOfDay}.`
    : `You complete ${sharePct}% of logs around ${proposedTimeOfDay} (${effectiveTimezone}). Adding a scheduled time may improve consistency.`;

  return {
    type: "timing_shift",
    title: `Shift reminder to ${proposedTimeOfDay}`,
    reason,
    confidence,
    evidence: {
      topUtcHour,
      convertedHour,
      timezone: effectiveTimezone,
      topHourCount,
      totalCompletions,
      share: Number(share.toFixed(4)),
      currentTimeOfDay: snapshot.timeOfDay,
    },
    proposedSchedule,
    scheduleSnapshot: snapshot,
    contentHash: computeContentHash("timing_shift", proposedSchedule),
  };
}

function evaluateFrequencyReduce(
  snapshot: ScheduleSnapshot,
  timing: AnalyticsTimingDto,
  trends: AnalyticsTrendsDto,
  thresholds: RuleThresholds,
): RecommendationCandidate | null {
  if (snapshot.frequency !== "daily") {
    return null;
  }

  const recentTotal = trends.completed + trends.missed;
  if (recentTotal < thresholds.minRecentLogs) {
    return null;
  }

  const rate =
    trends.completionRate ??
    (recentTotal > 0 ? trends.completed / recentTotal : null);
  if (rate === null || rate >= thresholds.lowRate) {
    return null;
  }

  const weekdayCounts: Array<{ weekday: number; count: number }> = [];
  for (let d = 1; d <= 7; d += 1) {
    weekdayCounts.push({ weekday: d, count: timing.byWeekday[d] ?? 0 });
  }

  weekdayCounts.sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return a.weekday - b.weekday;
  });

  const selectedDays = weekdayCounts
    .slice(0, thresholds.reducedDays)
    .map((entry) => entry.weekday)
    .sort((a, b) => a - b);

  const proposedSchedule: ProposedSchedule = {
    frequency: "custom",
    daysOfWeek: selectedDays,
  };

  const merged = applyProposedSchedule(snapshot, proposedSchedule);
  if (schedulesEqual(snapshot, merged)) {
    return null;
  }

  const gap = thresholds.lowRate - rate;
  const confidence: RecommendationConfidence =
    gap >= 0.25 ? "high" : gap >= 0.12 ? "medium" : "low";

  const ratePct = Math.round(rate * 100);
  return {
    type: "frequency_reduce",
    title: `Switch to ${thresholds.reducedDays} days per week`,
    reason: `Your 30-day completion rate on a daily schedule is ${ratePct}% (${trends.completed}/${recentTotal}). Focusing on your ${thresholds.reducedDays} strongest days can make the habit easier to sustain.`,
    confidence,
    evidence: {
      recentCompleted: trends.completed,
      recentMissed: trends.missed,
      recentTotal,
      completionRate: Number(rate.toFixed(4)),
      selectedDays,
      byWeekday: timing.byWeekday,
    },
    proposedSchedule,
    scheduleSnapshot: snapshot,
    contentHash: computeContentHash("frequency_reduce", proposedSchedule),
  };
}

function evaluateDaysAdjust(
  snapshot: ScheduleSnapshot,
  timing: AnalyticsTimingDto,
  thresholds: RuleThresholds,
): RecommendationCandidate | null {
  if (snapshot.frequency !== "weekly" && snapshot.frequency !== "custom") {
    return null;
  }

  const scheduledDays = snapshot.daysOfWeek
    ? [...new Set(snapshot.daysOfWeek)].sort((a, b) => a - b)
    : [];
  if (scheduledDays.length === 0 || scheduledDays.length >= 7) {
    return null;
  }

  const scheduledSet = new Set(scheduledDays);
  const scheduledTotal = scheduledDays.reduce(
    (sum, day) => sum + (timing.byWeekday[day] ?? 0),
    0,
  );
  const avgScheduled = scheduledTotal / scheduledDays.length;
  if (avgScheduled <= 0) {
    return null;
  }

  let weakestDay = scheduledDays[0] ?? 1;
  let weakestCount = timing.byWeekday[weakestDay] ?? 0;
  for (const day of scheduledDays) {
    const count = timing.byWeekday[day] ?? 0;
    if (count < weakestCount || (count === weakestCount && day < weakestDay)) {
      weakestCount = count;
      weakestDay = day;
    }
  }

  if (weakestCount >= avgScheduled * 0.5) {
    return null;
  }

  let strongestUnscheduledDay: number | null = null;
  let strongestUnscheduledCount = -1;
  for (let day = 1; day <= 7; day += 1) {
    if (scheduledSet.has(day)) continue;
    const count = timing.byWeekday[day] ?? 0;
    if (count > strongestUnscheduledCount) {
      strongestUnscheduledCount = count;
      strongestUnscheduledDay = day;
    }
  }

  if (
    strongestUnscheduledDay === null ||
    strongestUnscheduledCount <= weakestCount
  ) {
    return null;
  }

  const nextDays = scheduledDays
    .map((day) => (day === weakestDay ? strongestUnscheduledDay : day))
    .sort((a, b) => a - b);

  const proposedSchedule: ProposedSchedule = {
    daysOfWeek: nextDays,
  };

  const merged = applyProposedSchedule(snapshot, proposedSchedule);
  if (schedulesEqual(snapshot, merged)) {
    return null;
  }

  const improvementRatio =
    (strongestUnscheduledCount - weakestCount) / avgScheduled;
  const confidence: RecommendationConfidence =
    improvementRatio >= 1.0
      ? "high"
      : improvementRatio >= 0.5
        ? "medium"
        : "low";

  void thresholds;

  return {
    type: "days_adjust",
    title: `Swap day ${weakestDay} for day ${strongestUnscheduledDay}`,
    reason: `Scheduled weekday ${weakestDay} has only ${weakestCount} completions (under half your ${avgScheduled.toFixed(1)} scheduled-day average), while unscheduled weekday ${strongestUnscheduledDay} has ${strongestUnscheduledCount}.`,
    confidence,
    evidence: {
      currentDays: scheduledDays,
      weakestDay,
      weakestCount,
      avgScheduled: Number(avgScheduled.toFixed(2)),
      strongestUnscheduledDay,
      strongestUnscheduledCount,
      nextDays,
    },
    proposedSchedule,
    scheduleSnapshot: snapshot,
    contentHash: computeContentHash("days_adjust", proposedSchedule),
  };
}

export function evaluateActivityRules(
  input: RuleEngineInput,
): ActivityEvaluationResult {
  const { activity, timing, trends, now, thresholds } = input;

  if (activity.status === "archived") {
    return {
      status: "skipped",
      activityId: activity.id,
      skipReason: "archived",
      candidates: [],
    };
  }

  if (!activity.schedule) {
    return {
      status: "skipped",
      activityId: activity.id,
      skipReason: "no_schedule",
      candidates: [],
    };
  }

  const snapshot = toScheduleSnapshot(activity.schedule);
  if (snapshot.endDate && snapshot.endDate < todayUtcDateString(now)) {
    return {
      status: "skipped",
      activityId: activity.id,
      skipReason: "schedule_ended",
      candidates: [],
    };
  }

  const totalCompletions = getTotalTimingCompletions(timing);
  if (totalCompletions < thresholds.minCompletions) {
    return {
      status: "insufficient_data",
      activityId: activity.id,
      totalCompletions,
      completionsNeeded: thresholds.minCompletions - totalCompletions,
      candidates: [],
    };
  }

  const candidates: RecommendationCandidate[] = [];

  const timingCandidate = evaluateTimingShift(
    snapshot,
    timing,
    totalCompletions,
    now,
    thresholds,
  );
  if (timingCandidate) candidates.push(timingCandidate);

  const frequencyCandidate = evaluateFrequencyReduce(
    snapshot,
    timing,
    trends,
    thresholds,
  );
  if (frequencyCandidate) candidates.push(frequencyCandidate);

  const daysCandidate = evaluateDaysAdjust(snapshot, timing, thresholds);
  if (daysCandidate) candidates.push(daysCandidate);

  return {
    status: "evaluated",
    activityId: activity.id,
    totalCompletions,
    candidates,
  };
}
