# RoadWatch — Complete AWS DevOps, Self-Managed Kubernetes, Jenkins CI/CD & Monitoring Deployment Report

> **Project:** RoadWatch — AI-Powered Road Damage Detection & Repair Prioritization Platform  
> **Repository:** `https://github.com/Saad-i514/Dump-Detection` (Branch: `main`)  
> **AWS Account / Region:** `387030538614` / `ap-southeast-1` (Asia Pacific – Singapore)  
> **Infrastructure as Code:** Terraform (`infra/aws-cicd/` and `infra/aws-k8s/`)

---

## 1. Executive Summary

RoadWatch is a full-stack civic infrastructure monitoring platform that lets citizens and municipal authorities upload road surface images or inspection videos, runs automated YOLO computer-vision inference to detect road defects (`D00` Longitudinal Crack, `D10` Transverse Crack, `D20` Alligator Crack, `D40` Pothole), deduplicates overlapping reports geospatially, prioritizes maintenance tickets, and verifies proof-of-repair.

To support production-grade reliability, zero-downtime updates, and full observability, the system is deployed on **AWS** using **four dedicated EC2 instances**, **Terraform Infrastructure-as-Code**, **Docker multi-stage builds**, **AWS ECR**, a **self-managed 3-node Kubernetes cluster (`kubeadm` + `containerd`)**, a **13-stage automated Jenkins CI/CD pipeline**, **AWS CloudFront HTTPS edge delivery**, and **Prometheus + Grafana + Alertmanager** monitoring.

### What Happens When a Developer Pushes Code
1. A developer runs `git push origin main`.
2. GitHub fires a push webhook to the **Jenkins EC2** server (`18.143.139.31:8080/github-webhook/`).
3. Jenkins automatically checks out the code, runs syntax checks, unit tests, and full JWT/RBAC integration tests. **If any test fails, deployment stops immediately.**
4. Jenkins builds minimal, non-root multi-stage Docker images for the FastAPI backend and Next.js frontend, tags them with `<build-number>-<git-sha>` and `latest`, and pushes them to **AWS ECR** using its EC2 IAM instance profile (zero hardcoded AWS keys).
5. Jenkins connects over the **private VPC** (`172.31.46.37:6443`) using a least-privilege Kubernetes ServiceAccount (`jenkins-deployer`, scoped strictly to the `roadwatch` namespace) and performs a zero-downtime rolling update.
6. The Kubernetes worker nodes pull the new private ECR images automatically via `kubelet`'s `ecr-credential-provider` (using their EC2 IAM role) and replace pods one by one only after readiness probes pass.
7. Jenkins runs an automated health check against `/api/v1/health` and `/`. **If the rollout or health check fails, Jenkins automatically executes `kubectl rollout undo` to restore the previous healthy version.**
8. Prometheus continuously scrapes application, Kubernetes, Jenkins, and EC2 metrics, visualizing them across **27 Grafana dashboards** and evaluating **9 Alertmanager alert rules**.

---

## 2. Live Public & Administrative Endpoints

| Service | Live URL | Access Policy |
| --- | --- | --- |
| **RoadWatch Web Application** | `https://d7wo3mfkaafg6.cloudfront.net/` | Public HTTPS (HTTP redirects to HTTPS) |
| **Backend OpenAPI / Swagger Docs** | `https://d7wo3mfkaafg6.cloudfront.net/docs` | Public HTTPS |
| **Backend Health Endpoint** | `https://d7wo3mfkaafg6.cloudfront.net/api/v1/health` | Public HTTPS |
| **Grafana Monitoring Dashboards** | `https://d7wo3mfkaafg6.cloudfront.net/grafana` | HTTPS + Username/Password (`admin`, password in `/root/grafana-admin-pass` on Control Plane) |
| **Kubernetes Web UI (Headlamp)** | `https://d7wo3mfkaafg6.cloudfront.net/k8s/` | HTTPS + Short-Lived Kubernetes Bearer Token |
| **Direct Worker Node Ingress** | `http://47.129.229.182/` & `http://56.10.189.211/` | Public HTTP (supports up to 300s long video uploads) |
| **Jenkins CI/CD Dashboard** | `http://18.143.139.31:8080` | Restricted by Security Group to Admin IP (`154.192.12.59/32`) + GitHub Webhook CIDRs |
| **Prometheus & Alertmanager** | Internal `ClusterIP` only | **Not exposed publicly** — accessed via SSH port-forward |
| **External YOLO ML API** | `https://d27aph0gu4g2ie.cloudfront.net/docs` | Managed externally (EC2 `i-060780cf7ac3abb2c`, untouched) |

---

## 3. High-Level System Architecture

```mermaid
flowchart LR
    Dev["Developer\n(git push main)"] --> GH["GitHub Repository\nSaad-i514/Dump-Detection"]
    GH -- "Push Webhook\nTCP :8080" --> J["EC2 #1: roadwatch-jenkins\nt3.small | 18.143.139.31\nJenkins LTS + Docker + kubectl + Helm\n+ Node Exporter (:9100)"]
    J -- "IAM Instance Profile\nPush Images" --> ECR["AWS ECR (Private)\nroadwatch-backend\nroadwatch-frontend"]
    J -- "Private VPC :6443\nScoped RBAC Deploy" --> CP["EC2 #2: roadwatch-k8s-cp\nm7i-flex.large (8 GB RAM)\nK8s v1.31 Control Plane (NoSchedule)\nPrometheus + Grafana + Alertmanager\nHeadlamp (/k8s)"]

    Users["Public Users"] -- "HTTPS :443" --> CF["AWS CloudFront\nd7wo3mfkaafg6.cloudfront.net\n(HTTP → HTTPS)"]
    CF -- "HTTP :80" --> W1["EC2 #3: roadwatch-k8s-worker-1\nc7i-flex.large (4 GB RAM)\nIngress-NGINX + Backend (x2)\nFrontend (x1) + Calico VXLAN"]
    W1 <-- "Calico VXLAN\nPod Overlay" --> W2["EC2 #4: roadwatch-k8s-worker-2\nc7i-flex.large (4 GB RAM)\nIngress-NGINX + Frontend (x1)\nCalico VXLAN"]

    ECR -- "kubelet ECR Provider\nIAM Read-Only (6h refresh)" --> W1
    ECR -- "kubelet ECR Provider\nIAM Read-Only (6h refresh)" --> W2
    CP -- "Private VPC Scrape\n:9100 & :8080/prometheus" --> J
    W1 -- "Async Video Jobs\n/detect & /detect/video/jobs" --> ML["External YOLO ML Service\nd27aph0gu4g2ie.cloudfront.net"]
```

---

## 4. Application Stack & Containerization Summary

### 4.1 Backend (`backend/`)
- **Framework:** Python 3.11, FastAPI, Uvicorn, SQLAlchemy 2.0 (async), Pydantic v2, `httpx`, `PyJWT` + `bcrypt`, `prometheus-fastapi-instrumentator`.
- **Key Features:**
  - JWT Authentication & Role-Based Access Control (`CITIZEN` vs `OFFICIAL`).
  - Image & Video damage ingestion with automatic `409 Conflict` fallback to async ML job polling (`/detect/video/jobs`).
  - Video track grouping: consolidates multi-frame detections into **1 ticket per damage class** (`D00`, `D10`, `D20`, `D40`) with zero duplicate rows.
  - Geospatial deduplication (Haversine `< 20m`), severity/priority scoring, corridor bundling, and AI proof-of-repair verification.
  - Internal `/metrics` endpoint exposing HTTP request counts, status codes, and latency histograms for Prometheus.
- **Container (`backend/Dockerfile`):** Multi-stage `python:3.11-slim` build, non-root `appuser` (UID `10001`), `.dockerignore` excluding `.env` and test files, built-in health check on `/api/v1/health`.

### 4.2 Frontend (`frontend/`)
- **Framework:** Node 20, Next.js `16.4.6` (`output: "standalone"`), React 19, TypeScript, Tailwind CSS v4, Leaflet GIS maps, Recharts analytics.
- **Same-Origin Routing:** Built with `NEXT_PUBLIC_API_BASE_URL=/` so all browser API calls go through the same domain (`https://d7wo3mfkaafg6.cloudfront.net/api/v1/...`), eliminating cross-origin issues.
- **Container (`frontend/Dockerfile`):** 3-stage `node:20-alpine` build (`deps` → `builder` → `runner`), non-root `nextjs` user (UID `10001`), custom RoadWatch SVG/ICO/Apple favicons.

---

## 5. Complete Documentation Suite

Each aspect of the infrastructure has a dedicated deep-dive report in [`docs/`](docs/):

| Document | Contents |
| --- | --- |
| [`docs/AWS_INFRASTRUCTURE.md`](docs/AWS_INFRASTRUCTURE.md) | Complete AWS inventory (VPC, subnets, 4 EC2 instances, CloudFront, ECR, IAM roles, Security Groups), Terraform structure, cost profile, and Phase 11 HA roadmap |
| [`docs/KUBERNETES.md`](docs/KUBERNETES.md) | Self-managed `kubeadm` + `containerd` cluster design, Calico VXLAN networking, kubelet ECR credential provider, every `k8s/` manifest explained, HPA, rolling updates, rollback, Neon PostgreSQL switchover, and Headlamp Web UI |
| [`docs/JENKINS_CICD.md`](docs/JENKINS_CICD.md) | Automated Jenkins setup, plugin list, encrypted credentials, GitHub webhook flow, full breakdown of all 13 `Jenkinsfile` stages, and automatic rollback mechanics |
| [`docs/MONITORING.md`](docs/MONITORING.md) | `kube-prometheus-stack` architecture, Prometheus scrape targets, all 27 Grafana dashboards (with focus on the 7 core dashboards), all 9 Alertmanager rules, persistent PVCs, and SMTP email setup |
| [`docs/SECURITY.md`](docs/SECURITY.md) | Defense-in-depth security model: IAM least privilege, zero static AWS keys, Security Group isolation, private Kubernetes API, K8s RBAC, Calico NetworkPolicies, HTTPS CloudFront, and container hardening |
| [`docs/TROUBLESHOOTING.md`](docs/TROUBLESHOOTING.md) | Practical operations runbook covering pod debugging, ECR credential verification, Calico networking, Jenkins build failures, Prometheus/Grafana diagnostics, Headlamp tokens, and emergency rollbacks |
