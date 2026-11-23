/**
 * Self-contained HTTP client for the Activity Service internal endpoint.
 * Calling: POST /internal/v1/activity-logs
 */

export async function recordPartnerActivityLog({
  activityServiceUrl,
  internalToken,
  tenantId,
  userId,
  activityId,
  status = "completed",
  occurredAt,
  source = "integration",
  externalEventId,
  notes,
}) {
  const base = (activityServiceUrl || "http://localhost:3002").replace(
    /\/+$/,
    "",
  );
  const url = `${base}/internal/v1/activity-logs`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-service-token": internalToken || "dev_internal_service_token_secret",
    },
    body: JSON.stringify({
      tenantId,
      userId,
      activityId,
      status,
      occurredAt: occurredAt || new Date().toISOString(),
      source,
      externalEventId,
      notes: notes || `Recorded via partner event ${externalEventId}`,
    }),
  });

  const body = await response.json().catch(() => ({}));

  if (response.status === 200 || response.status === 201) {
    return {
      success: true,
      statusCode: response.status,
      data: body.data || body,
    };
  }

  const error = new Error(
    body.message || `Activity Service returned status ${response.status}`,
  );
  error.statusCode = response.status;
  error.errorCode = body.errorCode || "ACTIVITY_SERVICE_ERROR";
  throw error;
}
