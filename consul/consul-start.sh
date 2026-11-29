#!/bin/sh
set -eu

if [ -z "${ECS_CONTAINER_METADATA_URI_V4:-}" ]; then
  echo "ECS metadata endpoint is unavailable"
  exit 1
fi

TASK_JSON=$(wget -qO- "${ECS_CONTAINER_METADATA_URI_V4}/task")

TASK_IP=$(printf '%s' "$TASK_JSON" | \
  sed -n 's/.*"IPv4Addresses":[[:space:]]*\["\([^"]*\)".*/\1/p')

if [ -z "$TASK_IP" ]; then
  echo "Could not determine ECS task IP from metadata"
  exit 1
fi

echo "Starting Consul with task IP: $TASK_IP"

exec consul agent \
  -server \
  -bootstrap-expect=1 \
  -node=habitloop-consul \
  -bind="$TASK_IP" \
  -advertise="$TASK_IP" \
  -client=0.0.0.0 \
  -data-dir=/consul/data \
  -ui