#!/bin/sh
# Mock agent: simulates the full agent lifecycle without AI API costs.
# Boot -> heartbeat -> fake file edits -> git commit/push -> complete.
#
# Used for testing the K8s infrastructure (Helm chart, NATS, Postgres,
# merge worker, watchdog) without spending money on AI provider calls.

set -e

AGENT_NAME="${MYCELIUM_AGENT_NAME:-mock-agent}"
API_URL="${MYCELIUM_API_URL:-http://mycelium-empire-api:8080}"
TASK_ID="${MYCELIUM_TASK_ID:-mock-task}"
HEARTBEAT_INTERVAL="${MOCK_HEARTBEAT_INTERVAL:-10}"
WORK_DURATION="${MOCK_WORK_DURATION:-30}"

echo "[mock-agent] Starting agent: $AGENT_NAME"
echo "[mock-agent] API URL: $API_URL"
echo "[mock-agent] Task ID: $TASK_ID"

# Phase 1: Boot - register heartbeat
echo "[mock-agent] Phase 1: Registering heartbeat..."
curl -sf -X POST "$API_URL/api/agents/$AGENT_NAME/heartbeat" \
  -H "Content-Type: application/json" || echo "[mock-agent] heartbeat failed (API may not be ready)"

# Phase 2: Log session start
echo "[mock-agent] Phase 2: Logging session start..."
curl -sf -X POST "$API_URL/api/events" \
  -H "Content-Type: application/json" \
  -d "{\"agentName\":\"$AGENT_NAME\",\"eventType\":\"session_start\",\"level\":\"info\"}" \
  || echo "[mock-agent] event log failed"

# Phase 3: Simulate work with periodic heartbeats
echo "[mock-agent] Phase 3: Working for ${WORK_DURATION}s..."
elapsed=0
while [ "$elapsed" -lt "$WORK_DURATION" ]; do
  sleep "$HEARTBEAT_INTERVAL"
  elapsed=$((elapsed + HEARTBEAT_INTERVAL))
  echo "[mock-agent] Heartbeat ($elapsed/${WORK_DURATION}s)..."
  curl -sf -X POST "$API_URL/api/agents/$AGENT_NAME/heartbeat" \
    -H "Content-Type: application/json" || true

  # Log a fake tool event
  curl -sf -X POST "$API_URL/api/events" \
    -H "Content-Type: application/json" \
    -d "{\"agentName\":\"$AGENT_NAME\",\"eventType\":\"tool_start\",\"level\":\"info\",\"toolName\":\"mock_edit\"}" \
    || true
done

# Phase 4: Fake file edits and git commit
echo "[mock-agent] Phase 4: Creating mock changes..."
if [ -d /workspace ]; then
  cd /workspace
  echo "// Mock change by $AGENT_NAME at $(date -u +%Y-%m-%dT%H:%M:%SZ)" >> mock-change.txt
  git add -A
  git commit -m "chore: mock changes from $AGENT_NAME" --allow-empty || true
  git push origin HEAD 2>/dev/null || echo "[mock-agent] git push skipped (no remote configured)"
fi

# Phase 5: Send worker_done mail
echo "[mock-agent] Phase 5: Sending worker_done..."
curl -sf -X POST "$API_URL/api/mail/send" \
  -H "Content-Type: application/json" \
  -d "{\"from\":\"$AGENT_NAME\",\"to\":\"orchestrator\",\"subject\":\"Task $TASK_ID complete\",\"body\":\"Mock agent completed successfully.\",\"type\":\"worker_done\"}" \
  || echo "[mock-agent] mail send failed"

# Phase 6: Mark complete
echo "[mock-agent] Phase 6: Completing..."
curl -sf -X POST "$API_URL/api/agents/$AGENT_NAME/complete" \
  -H "Content-Type: application/json" || true

# Log session end
curl -sf -X POST "$API_URL/api/events" \
  -H "Content-Type: application/json" \
  -d "{\"agentName\":\"$AGENT_NAME\",\"eventType\":\"session_end\",\"level\":\"info\"}" \
  || true

echo "[mock-agent] Done. Agent $AGENT_NAME completed task $TASK_ID."
