#!/bin/bash
# Scale test: launch N mock agents simultaneously, monitor, and report.
# Usage: ./scripts/scale-test.sh [NUM_AGENTS] [WORK_DURATION]

set -euo pipefail

NUM_AGENTS="${1:-10}"
WORK_DURATION="${2:-30}"
HEARTBEAT_INTERVAL=5
API_URL="http://localhost:8080"
LABEL_PREFIX="scale-test"
POLL_INTERVAL=5

echo "============================================"
echo "  Mycelium Empire Scale Test"
echo "  Agents: $NUM_AGENTS"
echo "  Work duration: ${WORK_DURATION}s per agent"
echo "  Heartbeat interval: ${HEARTBEAT_INTERVAL}s"
echo "============================================"
echo ""

# --- Cleanup from previous runs ---
echo "[coordinator] Cleaning up previous test jobs..."
for i in $(seq -w 1 "$NUM_AGENTS"); do
  kubectl delete job "${LABEL_PREFIX}-${i}" 2>/dev/null || true
done
sleep 2

# Record start time
START_TIME=$(date +%s)
START_ISO=$(date -u +%Y-%m-%dT%H:%M:%SZ)

# --- Launch all agents ---
echo "[coordinator] Launching $NUM_AGENTS mock agents..."
for i in $(seq -w 1 "$NUM_AGENTS"); do
  AGENT_NAME="${LABEL_PREFIX}-${i}"
  TASK_ID="task-${i}"
  # Stagger work duration slightly: base + (agent_index * 3)s
  AGENT_DURATION=$((WORK_DURATION + (10#$i * 3)))

  cat <<EOF | kubectl apply -f - >/dev/null
apiVersion: batch/v1
kind: Job
metadata:
  name: ${AGENT_NAME}
  labels:
    mycelium/agent: ${AGENT_NAME}
    mycelium/capability: builder
    mycelium/runtime: mock
    mycelium/scale-test: "true"
spec:
  backoffLimit: 0
  ttlSecondsAfterFinished: 600
  template:
    metadata:
      labels:
        mycelium/agent: ${AGENT_NAME}
        mycelium/scale-test: "true"
    spec:
      restartPolicy: Never
      containers:
        - name: agent
          image: mycelium-empire-agent-mock:local
          imagePullPolicy: IfNotPresent
          env:
            - name: MYCELIUM_API_URL
              value: "http://mycelium-empire-api:8080"
            - name: MYCELIUM_AGENT_NAME
              value: "${AGENT_NAME}"
            - name: MYCELIUM_TASK_ID
              value: "${TASK_ID}"
            - name: MYCELIUM_CAPABILITY
              value: "builder"
            - name: MYCELIUM_RUNTIME
              value: "mock"
            - name: MOCK_WORK_DURATION
              value: "${AGENT_DURATION}"
            - name: MOCK_HEARTBEAT_INTERVAL
              value: "${HEARTBEAT_INTERVAL}"
          resources:
            requests:
              cpu: 10m
              memory: 32Mi
            limits:
              cpu: 100m
              memory: 64Mi
EOF
  echo "  -> Launched $AGENT_NAME (duration: ${AGENT_DURATION}s)"
done

LAUNCH_TIME=$(date +%s)
LAUNCH_ELAPSED=$((LAUNCH_TIME - START_TIME))
echo ""
echo "[coordinator] All $NUM_AGENTS agents launched in ${LAUNCH_ELAPSED}s"
echo ""

# --- Monitor loop ---
echo "[coordinator] Monitoring (poll every ${POLL_INTERVAL}s)..."
echo "---"
PEAK_ACTIVE=0
PEAK_CPU=""
PEAK_MEM=""

while true; do
  POD_OUTPUT=$(kubectl get pods -l mycelium/scale-test=true --no-headers 2>/dev/null || true)
  RUNNING=$(echo "$POD_OUTPUT" | grep -c "Running" 2>/dev/null || true)
  RUNNING=${RUNNING:-0}
  COMPLETED=$(echo "$POD_OUTPUT" | grep -c "Completed" 2>/dev/null || true)
  COMPLETED=${COMPLETED:-0}
  FAILED=$(echo "$POD_OUTPUT" | grep -cE "Error|Failed|CrashLoop" 2>/dev/null || true)
  FAILED=${FAILED:-0}
  PENDING=$(echo "$POD_OUTPUT" | grep -cE "Pending|ContainerCreating" 2>/dev/null || true)
  PENDING=${PENDING:-0}

  API_STATUS=$(curl -sf "$API_URL/api/status" 2>/dev/null || echo '{"activeAgents":"?"}')
  ACTIVE_AGENTS=$(echo "$API_STATUS" | grep -o '"activeAgents":[0-9]*' | grep -o '[0-9]*' || echo "?")

  NODE_METRICS=$(kubectl top nodes --no-headers 2>/dev/null | head -1)
  NODE_CPU=$(echo "$NODE_METRICS" | awk '{print $2}')
  NODE_MEM=$(echo "$NODE_METRICS" | awk '{print $4}')

  # Track peaks
  if [ "$ACTIVE_AGENTS" != "?" ] && [ "$ACTIVE_AGENTS" -gt "$PEAK_ACTIVE" ] 2>/dev/null; then
    PEAK_ACTIVE=$ACTIVE_AGENTS
    PEAK_CPU="$NODE_CPU"
    PEAK_MEM="$NODE_MEM"
  fi

  NOW=$(date +%H:%M:%S)
  echo "[$NOW] Pods: ${RUNNING} running, ${PENDING} pending, ${COMPLETED} completed, ${FAILED} failed | API active: ${ACTIVE_AGENTS} | Node: CPU=${NODE_CPU} MEM=${NODE_MEM}"

  TOTAL_DONE=$(( ${COMPLETED} + ${FAILED} ))
  if [ "$TOTAL_DONE" -ge "$NUM_AGENTS" ] && [ "${RUNNING}" -eq 0 ] && [ "${PENDING}" -eq 0 ]; then
    break
  fi

  sleep "$POLL_INTERVAL"
done

END_TIME=$(date +%s)
TOTAL_ELAPSED=$((END_TIME - START_TIME))

echo ""
echo "============================================"
echo "  SCALE TEST REPORT"
echo "============================================"
echo ""

# --- Job results ---
echo "## Job Results"
echo ""
JOB_OUTPUT=$(kubectl get jobs -l mycelium/scale-test=true --no-headers 2>/dev/null || true)
SUCCEEDED=$(echo "$JOB_OUTPUT" | grep -c "1/1" 2>/dev/null || true)
SUCCEEDED=${SUCCEEDED:-0}
FAILED_JOBS=$((NUM_AGENTS - SUCCEEDED))
echo "  Agents launched:    $NUM_AGENTS"
echo "  Succeeded:          $SUCCEEDED"
echo "  Failed:             $FAILED_JOBS"
if [ "$NUM_AGENTS" -gt 0 ]; then
  echo "  Success rate:       $((SUCCEEDED * 100 / NUM_AGENTS))%"
else
  echo "  Success rate:       N/A (no agents)"
fi
echo ""

# --- Timing ---
echo "## Timing"
echo ""
echo "  Launch time:        ${LAUNCH_ELAPSED}s (all $NUM_AGENTS jobs created)"
echo "  Total wall clock:   ${TOTAL_ELAPSED}s (launch to last completion)"
echo ""

# --- Resource usage ---
echo "## Resource Usage (Peak)"
echo ""
echo "  Peak active agents: $PEAK_ACTIVE"
echo "  Peak node CPU:      ${PEAK_CPU:-N/A}"
echo "  Peak node memory:   ${PEAK_MEM:-N/A}"
FINAL_METRICS=$(kubectl top nodes --no-headers 2>/dev/null | head -1)
echo "  Final node CPU:     $(echo "$FINAL_METRICS" | awk '{print $2, $3}')"
echo "  Final node memory:  $(echo "$FINAL_METRICS" | awk '{print $4, $5}')"
echo ""

# --- API metrics ---
echo "## API Metrics"
echo ""
EVENTS_RESP=$(curl -sf "$API_URL/api/events/errors" 2>/dev/null)
MAIL_RESP=$(curl -sf "$API_URL/api/mail" 2>/dev/null)
METRICS_RESP=$(curl -sf "$API_URL/metrics" 2>/dev/null)
STATUS_RESP=$(curl -sf "$API_URL/api/status" 2>/dev/null)

TOTAL_MAIL=$(echo "$MAIL_RESP" | grep -o '"id"' | wc -l | tr -d ' ')
ACTIVE_FINAL=$(echo "$STATUS_RESP" | grep -o '"activeAgents":[0-9]*' | grep -o '[0-9]*' || echo "0")

echo "  Mail messages:      $TOTAL_MAIL"
echo "  Active agents now:  $ACTIVE_FINAL"
echo ""

# --- Prometheus metrics snapshot ---
echo "## Prometheus Metrics"
echo ""
echo "$METRICS_RESP" | grep -E "^mycelium_" | while read -r line; do
  echo "  $line"
done
echo ""

# --- Per-agent event counts ---
echo "## Per-Agent Event Counts"
echo ""
printf "  %-20s %-8s %-8s\n" "Agent" "Events" "Status"
printf "  %-20s %-8s %-8s\n" "----" "------" "------"
for i in $(seq -w 1 "$NUM_AGENTS"); do
  AGENT_NAME="${LABEL_PREFIX}-${i}"
  AGENT_EVENTS=$(curl -sf "$API_URL/api/events/agent/$AGENT_NAME" 2>/dev/null)
  EVENT_COUNT=$(echo "$AGENT_EVENTS" | grep -o '"id"' | wc -l | tr -d ' ')
  JOB_STATUS=$(kubectl get job "$AGENT_NAME" -o jsonpath='{.status.conditions[0].type}' 2>/dev/null || echo "Unknown")
  printf "  %-20s %-8s %-8s\n" "$AGENT_NAME" "$EVENT_COUNT" "$JOB_STATUS"
done
echo ""

# --- Pod scheduling times ---
echo "## Pod Scheduling (creation -> start)"
echo ""
for i in $(seq -w 1 "$NUM_AGENTS"); do
  AGENT_NAME="${LABEL_PREFIX}-${i}"
  POD_NAME=$(kubectl get pods -l mycelium/agent="$AGENT_NAME" -o jsonpath='{.items[0].metadata.name}' 2>/dev/null)
  if [ -n "$POD_NAME" ]; then
    CREATED=$(kubectl get pod "$POD_NAME" -o jsonpath='{.metadata.creationTimestamp}' 2>/dev/null)
    STARTED=$(kubectl get pod "$POD_NAME" -o jsonpath='{.status.containerStatuses[0].state.terminated.startedAt}' 2>/dev/null)
    if [ -z "$STARTED" ]; then
      STARTED=$(kubectl get pod "$POD_NAME" -o jsonpath='{.status.startTime}' 2>/dev/null)
    fi
    echo "  $AGENT_NAME: created=$CREATED started=$STARTED"
  fi
done
echo ""

echo "============================================"
echo "  Test complete. Total time: ${TOTAL_ELAPSED}s"
echo "============================================"
