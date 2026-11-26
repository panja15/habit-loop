import crypto from "node:crypto";
import type {
  ProposedSchedule,
  RecommendationType,
  ScheduleSnapshot,
} from "../../models/recommendation.model.js";
import type { ActivityScheduleDto } from "../../schema/upstream.schema.js";

export function toScheduleSnapshot(schedule: ActivityScheduleDto): ScheduleSnapshot {
  const sortedDays =
    schedule.frequency === "daily" || !schedule.daysOfWeek
      ? null
      : [...schedule.daysOfWeek].sort((a, b) => a - b);

  return {
    frequency: schedule.frequency,
    daysOfWeek: sortedDays,
    timeOfDay: schedule.timeOfDay ?? null,
    timezone: schedule.timezone ?? null,
    startDate: schedule.startDate,
    endDate: schedule.endDate ?? null,
  };
}

export function applyProposedSchedule(
  current: ScheduleSnapshot,
  proposed: ProposedSchedule,
): ScheduleSnapshot {
  const nextFrequency = proposed.frequency ?? current.frequency;
  const rawDays =
    nextFrequency === "daily"
      ? null
      : proposed.daysOfWeek !== undefined
        ? proposed.daysOfWeek
        : current.daysOfWeek;

  const sortedDays = rawDays ? [...rawDays].sort((a, b) => a - b) : null;

  return {
    frequency: nextFrequency,
    daysOfWeek: sortedDays,
    timeOfDay:
      proposed.timeOfDay !== undefined ? proposed.timeOfDay : current.timeOfDay,
    timezone:
      proposed.timezone !== undefined ? proposed.timezone : current.timezone,
    startDate: current.startDate,
    endDate: current.endDate,
  };
}

export function schedulesEqual(a: ScheduleSnapshot, b: ScheduleSnapshot): boolean {
  if (a.frequency !== b.frequency) return false;
  if ((a.timeOfDay ?? null) !== (b.timeOfDay ?? null)) return false;
  if ((a.timezone ?? null) !== (b.timezone ?? null)) return false;
  if (a.startDate !== b.startDate) return false;
  if ((a.endDate ?? null) !== (b.endDate ?? null)) return false;

  const daysA = a.daysOfWeek ? [...a.daysOfWeek].sort((x, y) => x - y) : null;
  const daysB = b.daysOfWeek ? [...b.daysOfWeek].sort((x, y) => x - y) : null;
  if (daysA === null && daysB === null) return true;
  if (daysA === null || daysB === null) return false;
  if (daysA.length !== daysB.length) return false;
  return daysA.every((val, idx) => val === daysB[idx]);
}

export function computeContentHash(
  type: RecommendationType,
  proposed: ProposedSchedule,
): string {
  const normalized = {
    type,
    frequency: proposed.frequency ?? null,
    daysOfWeek: proposed.daysOfWeek
      ? [...proposed.daysOfWeek].sort((a, b) => a - b)
      : null,
    timeOfDay: proposed.timeOfDay ?? null,
    timezone: proposed.timezone ?? null,
  };
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(normalized))
    .digest("hex");
}

export function convertUtcHourToTimezone(
  utcHour: number,
  timeZone: string,
  referenceDate: Date,
): number {
  const utcPoint = new Date(
    Date.UTC(
      referenceDate.getUTCFullYear(),
      referenceDate.getUTCMonth(),
      referenceDate.getUTCDate(),
      utcHour,
      0,
      0,
      0,
    ),
  );

  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(utcPoint);
  const hourStr = parts.find((part) => part.type === "hour")?.value ?? "0";
  const parsed = Number.parseInt(hourStr, 10);
  return Number.isNaN(parsed) ? utcHour : parsed % 24;
}

export function circularHourDistance(hourA: number, hourB: number): number {
  const diff = Math.abs(hourA - hourB);
  return Math.min(diff, 24 - diff);
}

export function todayUtcDateString(now: Date): string {
  return now.toISOString().slice(0, 10);
}
