#!/bin/sh
# Mock agent: simulates the full agent lifecycle without AI API costs.
# Register -> heartbeat -> fake tool calls -> worker_done mail -> complete.

set -e

AGENT_NAME="${MYCELIUM_AGENT_NAME:-mock-agent}"
API_URL="${MYCELIUM_API_URL:-http://mycelium-empire-api:8080}"
TASK_ID="${MYCELIUM_TASK_ID:-mock-task}"
CAPABILITY="${MYCELIUM_CAPABILITY:-builder}"
RUNTIME="${MYCELIUM_RUNTIME:-mock}"
HEARTBEAT_INTERVAL="${MOCK_HEARTBEAT_INTERVAL:-10}"
WORK_DURATION="${MOCK_WORK_DURATION:-30}"

echo "[mock-agent] Starting agent: $AGENT_NAME"
echo "[mock-agent] API URL: $API_URL"
echo "[mock-agent] Task: $TASK_ID  Capability: $CAPABILITY  Runtime: $RUNTIME"
echo "[mock-agent] Work duration: ${WORK_DURATION}s  Heartbeat: ${HEARTBEAT_INTERVAL}s"

# Phase 1: Register via spawn endpoint
echo "[mock-agent] Phase 1: Registering..."
curl -sf -X POST "$API_URL/api/agents/spawn" \
  -H "Content-Type: application/json" \
  -d "{\"name\":\"$AGENT_NAME\",\"capability\":\"$CAPABILITY\",\"taskId\":\"$TASK_ID\",\"runtime\":\"$RUNTIME\"}" \
  || echo "[mock-agent] spawn registration failed (API may not be ready)"

# Phase 2: First heartbeat (transitions booting -> working)
echo "[mock-agent] Phase 2: First heartbeat..."
curl -sf -X POST "$API_URL/api/agents/$AGENT_NAME/heartbeat" \
  -H "Content-Type: application/json" || true

# Phase 3: Log session start event
echo "[mock-agent] Phase 3: Logging session start..."
curl -sf -X POST "$API_URL/api/events" \
  -H "Content-Type: application/json" \
  -d "{\"agentName\":\"$AGENT_NAME\",\"eventType\":\"session_start\",\"level\":\"info\"}" \
  || true

# Phase 4: Simulate work with periodic heartbeats and tool events
echo "[mock-agent] Phase 4: Working for ${WORK_DURATION}s..."
elapsed=0
tool_count=0
while [ "$elapsed" -lt "$WORK_DURATION" ]; do
  sleep "$HEARTBEAT_INTERVAL"
  elapsed=$((elapsed + HEARTBEAT_INTERVAL))
  tool_count=$((tool_count + 1))
  echo "[mock-agent] Heartbeat ($elapsed/${WORK_DURATION}s) tool_call #$tool_count"
  curl -sf -X POST "$API_URL/api/agents/$AGENT_NAME/heartbeat" \
    -H "Content-Type: application/json" || true
  curl -sf -X POST "$API_URL/api/events" \
    -H "Content-Type: application/json" \
    -d "{\"agentName\":\"$AGENT_NAME\",\"eventType\":\"tool_start\",\"level\":\"info\",\"toolName\":\"mock_edit_$tool_count\"}" \
    || true
done

# Phase 5: Git operations (skip if no repo)
echo "[mock-agent] Phase 5: Git operations..."
if [ -d /workspace ] && [ -d /workspace/.git ]; then
  cd /workspace
  git config user.name "mock-agent"
  git config user.email "mock-agent@mycelium-empire"
  echo "// Mock change by $AGENT_NAME at $(date -u +%Y-%m-%dT%H:%M:%SZ)" >> mock-change.txt
  git add -A
  git commit -m "chore: mock changes from $AGENT_NAME" --allow-empty || true
  git push origin HEAD 2>/dev/null || echo "[mock-agent] git push skipped"
else
  echo "[mock-agent] No git repo, skipping"
fi

# Phase 6: Send worker_done mail
echo "[mock-agent] Phase 6: Sending worker_done..."
curl -sf -X POST "$API_URL/api/mail/send" \
  -H "Content-Type: application/json" \
  -d "{\"from\":\"$AGENT_NAME\",\"to\":\"orchestrator\",\"subject\":\"Task $TASK_ID complete\",\"body\":\"Agent $AGENT_NAME completed $tool_count tool calls in ${WORK_DURATION}s.\",\"type\":\"worker_done\"}" \
  || echo "[mock-agent] mail send failed"

# Phase 7: Mark complete and log session end
echo "[mock-agent] Phase 7: Completing..."
curl -sf -X POST "$API_URL/api/agents/$AGENT_NAME/complete" \
  -H "Content-Type: application/json" || true
curl -sf -X POST "$API_URL/api/events" \
  -H "Content-Type: application/json" \
  -d "{\"agentName\":\"$AGENT_NAME\",\"eventType\":\"session_end\",\"level\":\"info\"}" \
  || true

echo "[mock-agent] Done. Agent $AGENT_NAME finished task $TASK_ID ($tool_count tool calls)."
