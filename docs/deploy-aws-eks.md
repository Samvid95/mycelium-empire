# Stage 2: AWS EKS Deployment (Placeholder)

> **Status:** Details TBD. This document outlines the rough plan for deploying
> Mycelium Empire to AWS EKS. It will be expanded once Stage 1 (Rancher Desktop
> local validation) is complete and the Helm chart is proven.

## Rough Outline

### 1. Create EKS Cluster

```bash
# Using eksctl (recommended for quick setup)
eksctl create cluster \
  --name mycelium-empire \
  --region us-west-2 \
  --node-type m5.large \
  --nodes 2 \
  --nodes-min 1 \
  --nodes-max 5
```

### 2. Optional: Use RDS for Postgres

Instead of running Postgres in-cluster, use AWS RDS for managed Postgres:

```yaml
# values-aws.yaml override
postgres:
  enabled: false
  external:
    host: mycelium-empire.xxxxx.us-west-2.rds.amazonaws.com
    port: 5432
    database: mycelium
    username: mycelium
    passwordSecretName: mycelium-rds-credentials
    passwordSecretKey: password
```

### 3. Deploy with Helm

```bash
helm install mycelium-empire charts/mycelium-empire/ \
  -f values-aws.yaml \
  --set git.repoUrl=https://github.com/your-org/your-repo.git \
  --set secrets.anthropicApiKey=$ANTHROPIC_API_KEY \
  --set secrets.githubToken=$GITHUB_TOKEN
```

### 4. Ingress for External API Access

Configure an ALB Ingress or use `kubectl port-forward` for initial testing:

```yaml
# values-aws.yaml
ingress:
  enabled: true
  className: alb
  annotations:
    alb.ingress.kubernetes.io/scheme: internet-facing
    alb.ingress.kubernetes.io/target-type: ip
  hosts:
    - host: mycelium-empire.your-domain.com
      paths:
        - path: /
          pathType: Prefix
```

### 5. Agent Node Pool (Spot Instances)

Create a separate node group for agent pods using Spot instances:

```bash
eksctl create nodegroup \
  --cluster mycelium-empire \
  --name agents \
  --node-type m5.xlarge \
  --nodes 0 \
  --nodes-min 0 \
  --nodes-max 10 \
  --spot
```

### 6. Cost Considerations

- **Control plane (always running):** ~$30-50/month on 1 small node
- **Agent pods (on-demand):** Pay only while tasks are running, Spot pricing saves ~60-70%
- **RDS Postgres (optional):** ~$15-30/month for db.t3.micro

## TODO

- [ ] Determine exact EKS configuration (node types, regions)
- [ ] Decide on managed Postgres (RDS) vs in-cluster
- [ ] Set up CI/CD for image builds to ECR
- [ ] Configure IAM roles for service accounts (IRSA)
- [ ] Set up DNS and TLS for API ingress
- [ ] Test with real AI agent workloads
