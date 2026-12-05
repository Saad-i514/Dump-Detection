# Self-Managed Kubernetes Guide (`kubeadm` + `containerd`)

## 1. Cluster Architecture
- **Version**: Kubernetes `v1.31.14` initialized via `kubeadm`
- **Container Runtime**: `containerd` (`SystemdCgroup = true`) — **Docker Engine is NOT installed on Kubernetes nodes**
- **CNI**: Calico `v3.28.2` (`192.168.0.0/16` Pod CIDR) — supports Kubernetes `NetworkPolicy` enforcement
- **Ingress**: `ingress-nginx` DaemonSet on host ports `80`/`443` (`proxy-body-size: 60m`, `proxy-read-timeout: 300s`)
- **Storage**: Rancher `local-path-provisioner` (default `StorageClass`)
- **Metrics**: Kubernetes `metrics-server` (powers `kubectl top` and `HorizontalPodAutoscaler`)

## 2. Private AWS ECR Authentication (Zero Static Secrets)
Instead of expiring `docker-registry` Secrets or hardcoded AWS keys, `kubelet` uses an official `credentialprovider.kubelet.k8s.io/v1` plugin (`/usr/local/bin/ecr-credential-provider` configured via `/etc/kubernetes/ecr-credential-provider-config.yaml`).
- Uses the EC2 IAM instance profile (`roadwatch-k8s-role`).
- Automatically refreshes ECR auth tokens every `6h` (`cacheDuration: 6h`).

## 3. Repository Manifests (`k8s/`)
| File | Purpose |
| --- | --- |
| `k8s/namespace.yaml` | Creates `roadwatch` namespace |
| `k8s/configmap.yaml` | Non-secret backend env vars (`ML_API_BASE_URL`, timeouts, limits) |
| `k8s/secret-template.yaml` | Template for `roadwatch-secrets` (`DATABASE_URL`, `JWT_SECRET_KEY` — created in-cluster only) |
| `k8s/resource-quota.yaml` | Namespace `ResourceQuota` and container `LimitRange` |
| `k8s/deployment.yaml` | `roadwatch-backend` (2 replicas, PVC, probes, limits, `/metrics`) & `roadwatch-frontend` (2 replicas, probes, limits), `RollingUpdate` (`maxUnavailable: 0`) |
| `k8s/service.yaml` | ClusterIP Services (`roadwatch-backend:8000`, `roadwatch-frontend:3000`) |
| `k8s/ingress.yaml` | Routes `/api`, `/docs`, `/redoc`, `/openapi.json`, `/uploads` → backend; `/` → frontend (`/metrics` NOT exposed publicly) |
| `k8s/hpa.yaml` | Auto-scales backend & frontend between 2–5 replicas at 75% CPU |
| `k8s/network-policy.yaml` | Restricts backend ingress to `ingress-nginx`, `monitoring`, and `frontend`; restricts frontend ingress to `ingress-nginx` |
| `k8s/rbac-jenkins.yaml` | Least-privilege `jenkins-deployer` ServiceAccount + `Role` scoped strictly to `roadwatch` namespace |

## 4. Rolling Updates & Rollback
```bash
# Inspect rollout history
kubectl -n roadwatch rollout history deployment/roadwatch-backend
kubectl -n roadwatch rollout history deployment/roadwatch-frontend

# Manual rollback to previous revision
kubectl -n roadwatch rollout undo deployment/roadwatch-backend
kubectl -n roadwatch rollout undo deployment/roadwatch-frontend
kubectl -n roadwatch rollout status deployment/roadwatch-backend
```

## 5. Switching to Neon PostgreSQL
```bash
ssh -i ~/.ssh/roadwatch-deploy-key.pem ubuntu@13.229.211.141
kubectl -n roadwatch create secret generic roadwatch-secrets \
  --from-literal=DATABASE_URL="postgresql+asyncpg://user:pass@ep-xxx.aws.neon.tech/neondb?ssl=require" \
  --from-literal=JWT_SECRET_KEY="$(kubectl -n roadwatch get secret roadwatch-secrets -o jsonpath='{.data.JWT_SECRET_KEY}' | base64 -d)" \
  --dry-run=client -o yaml | kubectl apply -f -
kubectl -n roadwatch rollout restart deployment/roadwatch-backend
```

## 6. Phase 10: Expanding to 4 Instances (Control Plane + 2 Workers)
1. Provision workers via Terraform: `terraform apply -var="worker_count=2"` in `infra/aws-k8s/`.
2. On `roadwatch-k8s-cp`: `sudo kubeadm token create --print-join-command`.
3. Run the join command on both worker nodes (both have `containerd`, `kubeadm`, and `ecr-credential-provider` pre-installed).
4. Label workers & re-taint control plane:
   ```bash
   kubectl label node <worker-1> workload=general
   kubectl label node <worker-2> workload=general
   kubectl taint nodes ip-172-31-46-37 node-role.kubernetes.io/control-plane:NoSchedule
   ```
> **Architecture Note:** Even with 2 worker nodes, a single control-plane node remains a **single point of failure** for the Kubernetes API and etcd.
