# RoadWatch (Dump-Detection) — Full-Stack AI Road Damage Detection & AWS DevOps Platform

**An end-to-end, production-style road damage detection, GIS ticket prioritization, and municipal repair verification platform — powered by YOLO Computer Vision, FastAPI, Next.js 16, Docker, Terraform, Self-Managed Kubernetes (`kubeadm`), Jenkins CI/CD, Prometheus, and Grafana on AWS.**

> **Note:** Despite the repository name `Dump-Detection`, the platform detects and prioritizes **road surface defects** (`D00` Longitudinal Cracks, `D10` Transverse Cracks, `D20` Alligator Cracks, and `D40` Potholes), not garbage or illegal dumping.

---

## Live Production Endpoints (AWS CloudFront HTTPS)

| Service | Live URL | Access |
| --- | --- | --- |
| **RoadWatch Web App (Frontend)** | [https://d7wo3mfkaafg6.cloudfront.net/](https://d7wo3mfkaafg6.cloudfront.net/) | Public HTTPS |
| **Backend API Swagger Docs** | [https://d7wo3mfkaafg6.cloudfront.net/docs](https://d7wo3mfkaafg6.cloudfront.net/docs) | Public HTTPS |
| **Backend Health Check** | [https://d7wo3mfkaafg6.cloudfront.net/api/v1/health](https://d7wo3mfkaafg6.cloudfront.net/api/v1/health) | Public HTTPS |
| **Grafana Monitoring Dashboards** | [https://d7wo3mfkaafg6.cloudfront.net/grafana](https://d7wo3mfkaafg6.cloudfront.net/grafana) | HTTPS + Login (`admin`) |
| **Kubernetes Web UI (Headlamp)** | [https://d7wo3mfkaafg6.cloudfront.net/k8s/](https://d7wo3mfkaafg6.cloudfront.net/k8s/) | HTTPS + K8s Bearer Token |
| **External YOLO ML Inference API** | [https://d27aph0gu4g2ie.cloudfront.net/docs](https://d27aph0gu4g2ie.cloudfront.net/docs) | Public HTTPS |
| **Jenkins CI/CD Dashboard** | `http://18.143.139.31:8080` | Restricted to Admin IP + GitHub Webhook CIDRs |

---

## System Architecture

```mermaid
flowchart LR
    Dev["Developer\n(git push main)"] --> GH["GitHub\nSaad-i514/Dump-Detection"]
    GH -- "Webhook :8080" --> J["EC2 #1: Jenkins CI/CD\nt3.small | Docker + kubectl + Helm\n13-Stage Pipeline + Auto-Rollback"]
    J -- "IAM Push" --> ECR["AWS ECR (Private)\nroadwatch-backend\nroadwatch-frontend"]
    J -- "Private VPC :6443\nLeast-Privilege RBAC" --> CP["EC2 #2: K8s Control Plane\nm7i-flex.large (8 GB RAM)\nkubeadm v1.31 + containerd\nPrometheus + Grafana + Headlamp"]

    Users["Public Users"] -- "HTTPS :443" --> CF["AWS CloudFront\nd7wo3mfkaafg6.cloudfront.net"]
    CF -- "HTTP :80" --> W1["EC2 #3: K8s Worker 1\nc7i-flex.large (4 GB RAM)\nIngress-NGINX + Backend (x2)\nFrontend (x1) + Calico VXLAN"]
    W1 <-- "Calico VXLAN" --> W2["EC2 #4: K8s Worker 2\nc7i-flex.large (4 GB RAM)\nIngress-NGINX + Frontend (x1)"]

    ECR -- "kubelet ECR Provider\n(IAM Role, 6h Refresh)" --> W1
    ECR -- "kubelet ECR Provider\n(IAM Role, 6h Refresh)" --> W2
    W1 -- "Async Video Jobs\n/detect & /detect/video/jobs" --> ML["External YOLO ML Service\nd27aph0gu4g2ie.cloudfront.net"]
```

---

## Key Capabilities

### 1. Full-Stack Application (`frontend/` + `backend/`)
- **Citizen Portal (`frontend/`):** Next.js 16 (React 19, TypeScript, Tailwind CSS v4, Leaflet GIS maps) for uploading road images or inspection videos, picking GPS coordinates, and tracking repair tickets.
- **Authority Dashboard (`frontend/`):** Interactive city defect map, Recharts analytics, priority queue management, corridor work-order bundling, and AI proof-of-repair review.
- **FastAPI Backend (`backend/`):** Async SQLAlchemy (SQLite PVC or Neon PostgreSQL via `DATABASE_URL`), JWT authentication (`bcrypt` + HS256) with `CITIZEN`/`OFFICIAL` RBAC, Haversine `< 20m` geospatial deduplication, priority scoring, automatic `409 → /detect/video/jobs` async ML polling, 1-ticket-per-damage-class video grouping, and internal `/metrics` Prometheus instrumentation.

### 2. YOLO Computer Vision ML Service (`api/` + `src/`)
- Detects 4 road damage classes using Ultralytics YOLO weights:
  - `D00` — Longitudinal Crack (type factor `0.35`)
  - `D10` — Transverse Crack (type factor `0.45`)
  - `D20` — Alligator Crack (type factor `0.75`)
  - `D40` — Pothole (type factor `1.00`)
- Supports synchronous image detection (`POST /detect`) and asynchronous multi-frame video tracking (`POST /detect/video/jobs` → `GET /detect/video/jobs/{job_id}`).

### 3. Production DevOps, Kubernetes & Observability
- **Terraform IaC (`infra/aws-k8s/`, `infra/aws-cicd/`):** Manages all 4 EC2 instances, IAM instance profiles (zero static AWS keys), least-privilege Security Groups, ECR repositories with lifecycle policies, and CloudFront HTTPS distribution.
- **Self-Managed Kubernetes (`k8s/`):** 3-node `kubeadm` v1.31 cluster on `containerd` (no Docker Engine on K8s nodes), Calico VXLAN CNI with `NetworkPolicy` enforcement, Ingress-NGINX, Metrics Server + HPA (2–5 replicas), `ResourceQuota`, non-root containers, and kubelet `ecr-credential-provider`.
- **13-Stage Jenkins CI/CD (`Jenkinsfile`):** GitHub webhook → lint/compile checks → unit & integration tests → multi-stage Docker build → ECR push (`<build>-<sha>`) → scoped RBAC K8s rolling deploy → health check → automatic `kubectl rollout undo` on failure.
- **Monitoring & Alerting (`k8s/monitoring/`):** `kube-prometheus-stack` with persistent PVCs, scraping all 3 K8s nodes, Jenkins EC2 (`:9100` & `/prometheus`), and FastAPI (`/metrics`), with **27 Grafana dashboards** and **9 Alertmanager rules**.

---

## Repository Layout

```text
├── backend/                  # FastAPI backend API, async ML client, tests, multi-stage Dockerfile
├── frontend/                 # Next.js 16 frontend portal, Leaflet/Recharts UI, standalone Dockerfile
├── nginx/                    # Nginx reverse proxy config (for local Docker Compose)
├── k8s/                      # Kubernetes manifests (namespace, deployments, ingress, HPA, RBAC, NetworkPolicy)
│   └── monitoring/           # kube-prometheus-stack values, ServiceMonitor, Alert rules, Grafana dashboards
├── infra/
│   ├── aws-k8s/              # Terraform IaC for 3-node K8s cluster + CloudFront HTTPS
│   ├── aws-cicd/             # Terraform IaC for Jenkins EC2, ECR repos, IAM, and Jenkins bootstrap scripts
│   └── main.tf               # Terraform IaC for the standalone YOLO ML inference server
├── api/ & src/               # YOLO ML inference service (deployed at d27aph0gu4g2ie.cloudfront.net)
├── docs/                     # Complete engineering & operations documentation suite
├── docker-compose.yml        # Full-stack local Docker Compose (backend + frontend + nginx)
├── Jenkinsfile               # 13-stage Kubernetes CI/CD pipeline with automatic rollback
└── DEPLOYMENT.md             # Master deployment overview & live endpoints guide
```

---

## Quick Local Start (Docker Compose)

```bash
cp .env.prod.example .env
docker compose up --build
# Frontend:     http://localhost/
# Swagger Docs: http://localhost/docs
# Health Check: http://localhost/api/v1/health
```

### Running Backend Tests Locally
```bash
cd backend
pip install -r requirements.txt
python test_video_async.py
python test_auth.py
```

---

## Complete Documentation Suite

| Report | Description |
| --- | --- |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Master deployment report, push-to-production flow, and live endpoints |
| [docs/AWS_INFRASTRUCTURE.md](docs/AWS_INFRASTRUCTURE.md) | AWS 4-EC2 inventory, CloudFront, ECR, IAM roles, Security Groups, Terraform, and HA roadmap |
| [docs/KUBERNETES.md](docs/KUBERNETES.md) | Self-managed `kubeadm` + `containerd`, Calico VXLAN, ECR credential provider, `k8s/` manifests, Neon DB switch, Headlamp UI |
| [docs/JENKINS_CICD.md](docs/JENKINS_CICD.md) | Automated Jenkins setup, plugins, GitHub webhook, all 13 `Jenkinsfile` stages, and rollback flow |
| [docs/MONITORING.md](docs/MONITORING.md) | Prometheus targets, 27 Grafana dashboards, 9 Alertmanager rules, PVCs, and SMTP email setup |
| [docs/SECURITY.md](docs/SECURITY.md) | IAM least privilege, zero static secrets, private K8s API/Prometheus, RBAC, and Calico NetworkPolicies |
| [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) | Diagnostic commands, ECR/Calico/Jenkins/Prometheus debugging, Headlamp tokens, and emergency rollback |
