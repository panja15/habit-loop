/**
 * Demo & End-to-End Verification Script (Public Gateway APIs Only)
 *
 * Usage:
 *   GATEWAY_URL=http://localhost:3000 npx tsx scripts/seedDemoData.ts
 */

const GATEWAY_URL = process.env.GATEWAY_URL ?? "http://localhost:3000";

async function apiJson<T>(
  path: string,
  options: RequestInit & { token?: string } = {},
): Promise<{ status: number; body: T }> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
  };

  const res = await fetch(`${GATEWAY_URL}${path}`, {
    ...options,
    headers,
  });
  const text = await res.text();
  const body = (text ? JSON.parse(text) : {}) as T;
  return { status: res.status, body };
}

async function main(): Promise<void> {
  const email = `demo-rec-${Date.now()}@habitloop.local`;
  const password = "DemoPassword123!";

  console.log(`1. Registering user ${email} via API Gateway...`);
  const reg = await apiJson<{
    data?: { user?: { id: string }; tenant?: { id: string } };
  }>("/api/v1/auth/register", {
    method: "POST",
    body: JSON.stringify({
      email,
      password,
      name: "Recommendation Demo User",
      tenantName: `DemoWorkspace-${Date.now()}`,
    }),
  });
  console.log("Register status:", reg.status);

  console.log("2. Logging in...");
  const login = await apiJson<{
    data?: { accessToken?: string };
  }>("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });

  const token = login.body.data?.accessToken;
  if (!token) {
    throw new Error(`Login failed (${login.status}): missing accessToken`);
  }

  console.log("3. Creating daily activity scheduled at 08:00 UTC...");
  const createAct = await apiJson<{ data?: { id: string } }>(
    "/api/v1/activities",
    {
      method: "POST",
      token,
      body: JSON.stringify({
        name: "Evening Reading (Demo)",
        category: "learning",
        schedule: {
          frequency: "daily",
          timeOfDay: "08:00",
          timezone: "UTC",
          startDate: "2026-10-01",
        },
      }),
    },
  );

  const activityId = createAct.body.data?.id;
  if (!activityId) {
    throw new Error(`Activity creation failed (${createAct.status})`);
  }

  console.log("4. Recording 12 completed logs clustered at 19:00 UTC...");
  for (let i = 1; i <= 12; i += 1) {
    const day = String(i).padStart(2, "0");
    await apiJson(`/api/v1/activities/${activityId}/logs`, {
      method: "POST",
      token,
      body: JSON.stringify({
        status: "completed",
        occurredAt: `2026-11-${day}T19:00:00.000Z`,
        notes: `Demo log #${i}`,
      }),
    });
  }

  console.log("5. Waiting 3s for RabbitMQ/Analytics consumption...");
  await new Promise((r) => setTimeout(r, 3000));

  console.log("6. Refreshing recommendations...");
  const refresh = await apiJson<{
    data?: Array<{ id: string; type: string; status: string }>;
    meta?: unknown;
  }>("/api/v1/recommendations/refresh", {
    method: "POST",
    token,
    body: JSON.stringify({ activityId }),
  });
  console.log("Refresh response:", JSON.stringify(refresh, null, 2));

  const rec = refresh.body.data?.[0];
  if (!rec) {
    console.log(
      "No recommendations generated yet (check Analytics /timing & /trends prerequisite).",
    );
    return;
  }

  console.log(`7. Applying recommendation ${rec.id}...`);
  const applyRes = await apiJson(`/api/v1/recommendations/${rec.id}/apply`, {
    method: "POST",
    token,
  });
  console.log("Apply response:", JSON.stringify(applyRes, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
