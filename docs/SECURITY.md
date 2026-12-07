# Security Architecture & Hardening Report

This document details the defense-in-depth security controls implemented across AWS, Jenkins, Docker, Kubernetes, and Monitoring.

---

## 1. Identity & Credential Management (Zero Hardcoded Secrets)

| Principle | Implementation |
| --- | --- |
| **No Static AWS Keys** | EC2 instances authenticate via **IAM Instance Profiles** (`roadwatch-jenkins-profile` and `roadwatch-k8s-profile`) using short-lived IMDSv2 STS credentials. |
| **Least-Privilege ECR Access** | Jenkins can push/pull **only** `arn:aws:ecr:ap-southeast-1:387030538614:repository/roadwatch-*`. Kubernetes nodes have **read-only** pull permissions on `roadwatch-*`. |
| **Auto-Refreshing Private Image Pulls** | Kubelet uses `/usr/local/bin/ecr-credential-provider` (`6h` token cache) — no static `dockerconfigjson` Secrets in Kubernetes. |
| **Zero Secrets in Git or Images** | `.gitignore` and `.dockerignore` exclude `.env`, `*.pem`, `*.tfstate*`, and `*.db`. Runtime secrets (`JWT_SECRET_KEY`, `DATABASE_URL`) live only in the in-cluster `roadwatch-secrets` Secret; Jenkins credentials live only in Jenkins's encrypted Credentials Store. |

---

## 2. Network & Edge Perimeter Security

```mermaid
flowchart LR
    Internet["Public Internet"] -- "HTTPS :443 ONLY\n(HTTP → HTTPS)" --> CF["CloudFront Edge\nd7wo3mfkaafg6.cloudfront.net"]
    Admin["Admin IP\n154.192.12.59/32"] -- "SSH :22 & Jenkins :8080\nK8s API :6443" --> VPC["Private VPC 172.31.0.0/16"]
    GH["GitHub Webhook CIDRs"] -- "TCP :8080 ONLY" --> J["Jenkins EC2"]
    VPC -. "BLOCKED FROM INTERNET" .-> Priv["K8s API :6443\nPrometheus :9090\nAlertmanager :9093\nNode Exporter :9100\nFastAPI /metrics"]
```

- **Kubernetes API (`6443`) is NEVER public:** Restricted by `roadwatch-k8s-sg` strictly to `roadwatch-jenkins-sg` (private VPC `172.31.46.37:6443`) and Admin IP (`154.192.12.59/32`).
- **Jenkins (`8080`) & SSH (`22`) are restricted:** Accessible only from the Admin IP (`154.192.12.59/32`) and official GitHub webhook IPv4 CIDRs from `api.github.com/meta` (plus private VPC scrape from `roadwatch-k8s-sg`).
- **Prometheus (`9090`) & Alertmanager (`9093`) are ClusterIP-only:** Never exposed via Ingress or Security Groups.
- **Grafana (`/grafana`) & Headlamp (`/k8s/`) are HTTPS + Authenticated:**
  - Served over TLS via AWS CloudFront (`redirect-to-https`).
  - Grafana requires `admin` + random 24-char password (stored only in `/root/grafana-admin-pass` with `chmod 600`).
  - Headlamp requires a short-lived Kubernetes ServiceAccount Bearer JWT (`--duration=2h`).
- **Application `/metrics` Isolation:** `k8s/ingress.yaml` intentionally omits `/metrics` so internal Prometheus telemetry is never publicly accessible.

---

## 3. Kubernetes & Container Hardening

1. **Least-Privilege Kubernetes RBAC (`k8s/rbac-jenkins.yaml`):**
   - Jenkins deploys using `jenkins-deployer` ServiceAccount bound via a namespaced `Role` + `RoleBinding` **exclusively to the `roadwatch` namespace**.
   - Verified with `kubectl auth can-i`: allowed to update deployments in `roadwatch`, **explicitly denied** access to `kube-system`, `monitoring`, or reading cluster Secrets.
2. **Calico NetworkPolicies (`k8s/network-policy.yaml`):**
   - `roadwatch-backend:8000` accepts traffic **only** from `ingress-nginx`, `monitoring`, `roadwatch-frontend`, and private cluster VPC/VXLAN CIDRs (`172.31.0.0/16`, `192.168.0.0/16`).
   - `roadwatch-frontend:3000` accepts traffic **only** from `ingress-nginx` and private cluster VPC/VXLAN CIDRs.
3. **Non-Root Containers & Resource Boundaries:**
   - `backend/Dockerfile` runs as `appuser` (UID `10001`); `frontend/Dockerfile` runs as `nextjs` (UID `10001`).
   - Every pod defines explicit CPU/memory `requests` and `limits`, backed by a namespace `ResourceQuota` and `LimitRange` (`k8s/resource-quota.yaml`).
4. **Application-Level Security:**
   - Passwords hashed with `bcrypt` (never stored or returned in plaintext).
   - Stateless HS256 JWT authentication with strict role-based authorization (`OFFICIAL` required for ticket status transitions; `CITIZEN` registration cannot self-assign `OFFICIAL`).

---

## 4. Security Trade-Offs (Why Each Control Was Chosen Over Alternatives)

| Security Control | Why We Used It | Why Not the Simpler Alternative? |
| --- | --- | --- |
| **IAM Instance Profiles** | Automatic short-lived STS token rotation via IMDSv2 | **Static IAM Access Keys** sit in plaintext on disk and cause full-account compromise if leaked |
| **Private K8s API (`:6443`)** | Accessible only from Jenkins SG & Admin IP | **Public `:6443` (`0.0.0.0/0`)** exposes the cluster control plane to internet-wide brute-force and CVE scanners |
| **ClusterIP-Only Prometheus & Alertmanager** | Zero public attack surface; accessed via SSH port-forward | **Public Prometheus** has no built-in login and exposes internal cluster topology and metric labels |
| **Namespaced K8s RBAC (`jenkins-deployer`)** | Jenkins can only manage `roadwatch` workloads | **`cluster-admin` in Jenkins** would let any compromised CI job read Secrets or destroy `kube-system` |
| **Calico `NetworkPolicy`** | Enforces explicit allow-list between Ingress, Monitoring, Frontend, and Backend | **Default Kubernetes networking** allows any compromised pod in any namespace to talk to every other pod freely |
| **Non-Root Docker Users (UID `10001`)** | Limits container-escape impact if an app vulnerability occurs | **Default `root` containers** give an attacker UID 0 inside the container |
| **Short-Lived Headlamp Tokens (`2h`–`24h`)** | Automatically expire if a browser tab or clipboard is left unattended | **Permanent non-expiring Secret tokens** stay valid forever until manually revoked |
