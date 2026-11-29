import type { Role } from "./lib/schemas/auth.schema.js";

export interface SessionTenant {
  id: string;
  name: string;
  role: Role;
}

export interface SessionData {
  userId: string;
  email?: string;
  tenantId: string | null;
  role: Role | null;
  tenants?: SessionTenant[];
  accessToken: string;
  refreshToken: string | null;
}

declare global {
  namespace App {
    interface Error {
      message: string;
      status?: number;
      code?: string;
    }

    interface Locals {
      session: SessionData | null;
      correlationId: string;
      nonce: string;
    }

    interface PageData {
      session: {
        userId: string;
        email?: string;
        tenantId: string | null;
        role: Role | null;
        tenants?: SessionTenant[];
      } | null;
      correlationId: string;
    }
  }
}

declare module "svelte/elements" {
  interface SvelteHTMLElements {
    "hl-activity-summary": {
      name?: string;
      category?: string;
      status?: "active" | "archived";
      "schedule-text"?: string;
      scheduleText?: string;
      streak?: number;
      "completed-count"?: number;
      completedCount?: number;
      "missed-count"?: number;
      missedCount?: number;
      "last-logged-at"?: string;
      lastLoggedAt?: string;
      sparkline?: number[];
      loading?: boolean;
      onhlLog?: (event: CustomEvent<{ status: "completed" | "missed" }>) => void;
      onhlOpen?: (event: CustomEvent<void>) => void;
    };
    "hl-challenge-card": {
      "c-title"?: string;
      cTitle?: string;
      description?: string;
      visibility?: "private" | "public";
      phase?: string;
      "start-date"?: string;
      startDate?: string;
      "end-date"?: string;
      endDate?: string;
      "target-count"?: number;
      targetCount?: number;
      "participant-count"?: number;
      participantCount?: number;
      progress?: number;
      joined?: boolean;
      onhlJoin?: (event: CustomEvent<void>) => void;
      onhlOpen?: (event: CustomEvent<void>) => void;
    };
    "hl-partner-tile": {
      provider?: string;
      name?: string;
      status?: "active" | "inactive" | "revoked";
      "linked-count"?: number;
      linkedCount?: number;
      "last-event-at"?: string;
      lastEventAt?: string;
      "last-event-status"?: string;
      lastEventStatus?: string;
      onhlManage?: (event: CustomEvent<void>) => void;
    };
    "hl-chart-widget": {
      type?: "line" | "bar";
      "c-title"?: string;
      cTitle?: string;
      labels?: string[];
      series?: Array<{ name: string; values: number[]; color?: string }>;
      unit?: string;
      "empty-text"?: string;
      emptyText?: string;
      loading?: boolean;
      onhlPointSelect?: (
        event: CustomEvent<{
          label: string;
          index: number;
          values: Array<{ series: string; value: number }>;
        }>,
      ) => void;
    };
  }
}

export {};
