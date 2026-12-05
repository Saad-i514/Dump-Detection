# Security Architecture & Hardening Guide

## 1. AWS IAM & Credential Security
- **Zero long-lived AWS keys** on EC2 instances or in Kubernetes Secrets.
- `roadwatch-jenkins-role` is restricted to ECR push/pull on `roadwatch-*` repositories only.
- `roadwatch-k8s-role` is restricted to ECR read-only pull on `roadwatch-*`, consumed by `kubelet`'s auto-refreshing `ecr-credential-provider` (6h token cache).
- No `.env` files, private keys, or passwords are committed to GitHub.

## 2. Network & Security Group Isolation
- **Kubernetes API (`6443`)**: **Never exposed publicly** — restricted strictly to `roadwatch-jenkins-sg` (private VPC `172.31.46.37:6443`) and admin IP `154.192.12.59/32`.
- **Jenkins (`8080`) & SSH (`22`)**: Restricted to admin IP + official GitHub webhook CIDRs (and private VPC `roadwatch-k8s-sg` for Prometheus scraping).
- **Prometheus & Alertmanager**: `ClusterIP` only — **not exposed publicly**.
- **Grafana (`/grafana`) & Headlamp (`/k8s/`)**: Served over **HTTPS via AWS CloudFront** (`https://d7wo3mfkaafg6.cloudfront.net`, HTTP → HTTPS redirect) and protected by authentication (Grafana `admin` password stored at `/root/grafana-admin-pass`; Headlamp short-lived Kubernetes Bearer Token).
- **Internal Communication**: Jenkins → K8s API (`172.31.46.37:6443`), Jenkins → Worker 1 Health Check (`172.31.39.47:80`), and Prometheus → Jenkins (`172.31.32.27:9100`, `172.31.32.27:8080`) all traverse the private VPC.

## 3. Kubernetes Security Controls
- **RBAC Least Privilege**: `jenkins-deployer` ServiceAccount is bound via `Role` + `RoleBinding` strictly to the `roadwatch` namespace (cannot read Secrets or touch `kube-system` or `monitoring`).
- **Calico NetworkPolicies**: `k8s/network-policy.yaml` restricts `roadwatch-backend` ingress to `ingress-nginx`, `monitoring`, `roadwatch-frontend`, and private VPC/VXLAN CIDRs (`172.31.0.0/16`, `192.168.0.0/16`), and restricts `roadwatch-frontend` ingress to `ingress-nginx` and cluster VPC/VXLAN CIDRs.
- **Application `/metrics` Isolation**: Ingress routes only `/api`, `/docs`, `/redoc`, `/openapi.json`, `/uploads`, and `/` — `/metrics` is internal-only for Prometheus.
- **Container Hardening**: Both backend (`appuser`, UID `10001`) and frontend (`nextjs`, UID `10001`) run as non-root users with explicit CPU/memory limits and `ResourceQuota` enforcement.
