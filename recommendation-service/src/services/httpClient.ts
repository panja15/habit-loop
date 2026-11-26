import type { ZodType, ZodTypeDef } from "zod";
import { config } from "../config/index.js";

export type UpstreamErrorKind =
  | "unavailable"
  | "not_found"
  | "validation"
  | "conflict"
  | "invalid_payload";

export class UpstreamError extends Error {
  public readonly kind: UpstreamErrorKind;
  public readonly statusCode: number;
  public readonly upstreamName: string;

  constructor(
    kind: UpstreamErrorKind,
    statusCode: number,
    upstreamName: string,
    message: string,
  ) {
    super(message);
    this.name = "UpstreamError";
    this.kind = kind;
    this.statusCode = statusCode;
    this.upstreamName = upstreamName;
  }
}

export interface UpstreamRequestOptions {
  baseUrl: string;
  path: string;
  method: "GET" | "PUT";
  authHeader: string;
  correlationId?: string;
  body?: unknown;
  upstreamName: string;
  timeoutMs?: number;
}

async function executeSingleFetch(
  options: UpstreamRequestOptions,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? config.UPSTREAM_TIMEOUT_MS,
  );

  try {
    const headers: Record<string, string> = {
      Authorization: options.authHeader,
      Accept: "application/json",
    };
    if (options.correlationId) {
      headers["x-correlation-id"] = options.correlationId;
    }
    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    return await fetch(`${options.baseUrl}${options.path}`, {
      method: options.method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
  } catch (err) {
    throw new UpstreamError(
      "unavailable",
      503,
      options.upstreamName,
      `${options.upstreamName} request failed: ${err instanceof Error ? err.message : "network error"}`,
    );
  } finally {
    clearTimeout(timeout);
  }
}

export async function callUpstreamJson<T>(
  options: UpstreamRequestOptions,
  schema: ZodType<T, ZodTypeDef, unknown>,
): Promise<T> {
  let response: Response;

  try {
    response = await executeSingleFetch(options);
    if (options.method === "GET" && response.status >= 500) {
      response = await executeSingleFetch(options);
    }
  } catch (firstErr) {
    if (
      options.method === "GET" &&
      firstErr instanceof UpstreamError &&
      firstErr.kind === "unavailable"
    ) {
      response = await executeSingleFetch(options);
    } else {
      throw firstErr;
    }
  }

  if (response.status === 404) {
    throw new UpstreamError("not_found", 404, options.upstreamName, `${options.upstreamName} resource not found`);
  }
  if (response.status === 400) {
    throw new UpstreamError("validation", 400, options.upstreamName, `${options.upstreamName} rejected request payload`);
  }
  if (response.status === 409) {
    throw new UpstreamError("conflict", 409, options.upstreamName, `${options.upstreamName} resource conflict`);
  }
  if (response.status >= 500 || response.status === 401 || response.status === 403) {
    throw new UpstreamError(
      "unavailable",
      503,
      options.upstreamName,
      `${options.upstreamName} returned status ${response.status}`,
    );
  }
  if (!response.ok) {
    throw new UpstreamError(
      "unavailable",
      503,
      options.upstreamName,
      `${options.upstreamName} returned unexpected status ${response.status}`,
    );
  }

  let json: unknown;
  try {
    json = await response.json();
  } catch {
    throw new UpstreamError(
      "invalid_payload",
      503,
      options.upstreamName,
      `${options.upstreamName} returned invalid JSON`,
    );
  }

  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    throw new UpstreamError(
      "invalid_payload",
      503,
      options.upstreamName,
      `${options.upstreamName} returned unexpected payload shape`,
    );
  }

  return parsed.data;
}

export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  const safeLimit = Math.max(1, Math.min(limit, items.length || 1));
  let cursor = 0;

  async function runNext(): Promise<void> {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      const item = items[idx];
      if (item !== undefined) {
        results[idx] = await worker(item, idx);
      }
    }
  }

  const workers: Promise<void>[] = [];
  for (let i = 0; i < safeLimit; i += 1) {
    workers.push(runNext());
  }
  await Promise.all(workers);
  return results;
}
