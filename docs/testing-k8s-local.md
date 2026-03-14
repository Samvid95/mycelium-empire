# Stage 1: Local K8s Validation with Rancher Desktop

Test the full Mycelium Empire K8s architecture locally before deploying to a cloud cluster.

## Prerequisites

- [Rancher Desktop](https://rancherdesktop.io/) installed with Kubernetes enabled
- `kubectl` configured to use the Rancher Desktop context
- `helm` v3 installed
- Docker available (Rancher Desktop provides this)

## Step 1: Build Images Locally

Build the control plane and mock agent images into Rancher Desktop's container runtime:

```bash
# API server (tag matches values-local.yaml)
docker build -t mycelium-empire-api:local -f docker/api/Dockerfile .

# Mock agent (simulates full lifecycle without AI API costs)
docker build -t mycelium-empire-agent-mock:local -f docker/agent-mock/Dockerfile .
```

## Step 2: Deploy with Helm

```bash
# Install the Mycelium Empire chart with local overrides
helm install mycelium-empire charts/mycelium-empire/ -f charts/mycelium-empire/values-local.yaml

# Watch pods come up
kubectl get pods -w

# Expected: api, postgres, nats pods Running (merge-worker and watchdog are
# scaled to 0 replicas in values-local.yaml)
```

## Step 3: Port-Forward the API Server

```bash
kubectl port-forward svc/mycelium-empire-api 8080:8080
```

## Step 4: Configure the CLI

```bash
export MYCELIUM_API_URL=http://localhost:8080
export MYCELIUM_MODE=k8s
```

## Step 5: Validate the Control Plane

```bash
# Health check
curl http://localhost:8080/api/health
# Expected: {"status":"ok","timestamp":"..."}

# System status
curl http://localhost:8080/api/status
# Expected: {"status":"ok","activeAgents":0,"activeRun":null,...}

# Prometheus metrics
curl http://localhost:8080/metrics
# Expected: mycelium_active_agents 0, mycelium_info{version="..."} 1, etc.
```

## Step 6: Test with Mock Agent

Create a mock agent Job to validate the full lifecycle:

```bash
# Create overlay ConfigMap
kubectl create configmap overlay-mock-test-1 \
  --from-literal=CLAUDE.md="# Mock Test Agent\nJust a test."

# Create the mock agent Job
cat <<EOF | kubectl apply -f -
apiVersion: batch/v1
kind: Job
metadata:
  name: mock-test-1
  labels:
    mycelium/agent: mock-test-1
    mycelium/capability: builder
    mycelium/runtime: mock
spec:
  backoffLimit: 0
  ttlSecondsAfterFinished: 300
  template:
    metadata:
      labels:
        mycelium/agent: mock-test-1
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
              value: "mock-test-1"
            - name: MYCELIUM_TASK_ID
              value: "test-task-1"
            - name: MOCK_WORK_DURATION
              value: "20"
            - name: MOCK_HEARTBEAT_INTERVAL
              value: "5"
EOF

# Watch the Job run
kubectl logs -f job/mock-test-1

# Verify events were recorded
curl http://localhost:8080/api/events/agent/mock-test-1

# Verify mail was sent
curl http://localhost:8080/api/mail
```

## What to Validate

- [ ] All control plane pods start and reach Running state
- [ ] API server health endpoint responds
- [ ] Postgres is accessible from API server (status endpoint works)
- [ ] NATS JetStream is running (check nats pod logs)
- [ ] Mock agent Job creates and runs to completion
- [ ] Heartbeat events appear in /api/events
- [ ] worker_done mail appears in /api/mail
- [ ] Prometheus /metrics endpoint returns correct gauges
- [ ] Job auto-cleans after TTL expires

## Cleanup

```bash
# Remove the mock Job
kubectl delete job mock-test-1
kubectl delete configmap overlay-mock-test-1

# Uninstall the chart
helm uninstall mycelium-empire
```

## Troubleshooting

- **Pods stuck in Pending:** Check node resources with `kubectl describe node`
- **API server CrashLoopBackOff:** Check logs with `kubectl logs deploy/mycelium-empire-api`
- **Postgres not starting:** Check PVC with `kubectl get pvc` -- Rancher Desktop needs a StorageClass
- **Images not found:** Make sure you built images locally (Step 1) -- Rancher Desktop shares its Docker daemon with K8s
