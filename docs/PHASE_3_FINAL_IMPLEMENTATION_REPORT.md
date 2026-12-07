# PHASE 3: Comprehensive Final Implementation Report and Demonstration

| Field | Details |
| --- | --- |
| **Institution** | Military College of Signals (MCS), NUST — Rawalpindi |
| **Course** | Software Construction (BESE-30ABC, Fall 2026) |
| **Instructor** | Snr. Lec. Fawad Khan |
| **Targeted CLO** | CLO 3 — Bloom's Taxonomy Level: C3 (Apply) [10 Marks] |
| **Project Title** | **RoadWatch** — AI-Assisted Road Damage Detection, GIS Prioritization & Cloud DevOps Platform |
| **Live Production App** | `https://d7wo3mfkaafg6.cloudfront.net/` |
| **Live Swagger API Docs** | `https://d7wo3mfkaafg6.cloudfront.net/docs` |
| **Live Grafana Dashboards** | `https://d7wo3mfkaafg6.cloudfront.net/grafana` |
| **Live Kubernetes UI (Headlamp)** | `https://d7wo3mfkaafg6.cloudfront.net/k8s/` |
| **Jenkins CI/CD Server** | `http://18.143.139.31:8080` *(Admin IP + GitHub Webhook CIDRs)* |

---

## 1. Executive Summary & System Integration

Phase 3 delivers the complete, working, publicly accessible implementation of **RoadWatch**. The system unifies three independently developed workstreams into a single cohesive, automated production platform:
- **Backend (`backend/`, integrated from branch `Haxxan`):** Python 3.11 + FastAPI + async SQLAlchemy ORM connected to managed **Neon PostgreSQL (`ap-southeast-1`)**, implementing JWT/bcrypt RBAC authentication, geospatial Haversine deduplication (`< 20m`), priority scoring, corridor bundling, AI proof-of-repair verification, async YOLO video job polling, and Prometheus `/metrics` instrumentation.
- **Frontend (`frontend/`, integrated from branch `Tooba`):** TypeScript + Next.js `16.4.6` (React 19, Tailwind CSS v4, `output: "standalone"`), delivering the Citizen Reporting & Tracking Portal, interactive Leaflet GIS maps, Recharts analytics, Authority Command Dashboard, JWT Auth/Profile flows, and custom RoadWatch SVG/ICO/Apple favicons.
- **DevOps, Cloud & Observability (`infra/aws-k8s/`, `k8s/`, `Jenkinsfile`):** Automated Terraform 4-EC2 AWS deployment (`roadwatch-jenkins`, `roadwatch-k8s-cp`, `roadwatch-k8s-worker-1`, `roadwatch-k8s-worker-2`), 13-stage Jenkins CI/CD pipeline with automatic rollback, private AWS ECR with kubelet `ecr-credential-provider`, self-managed 3-node Kubernetes (`kubeadm` v1.31 + `containerd` + Calico VXLAN), AWS CloudFront HTTPS, Prometheus + Grafana (27 dashboards) + Alertmanager (9 rules), and Headlamp Web UI.

> *Programming Language Note:* Python (FastAPI) and TypeScript (Next.js) were utilized to provide native async interoperability with the PyTorch/Ultralytics YOLO computer-vision inference API and modern browser-based GIS mapping.

---

## 2. Codebase Structure & Module Breakdown

| Directory / File | Responsibility |
| --- | --- |
| `backend/app/main.py` | FastAPI app entrypoint, lifespan DB/ML initialization, CORS, static `/uploads` mount, and Prometheus `/metrics` instrumentation |
| `backend/app/core/` | `config.py` (Pydantic settings & Neon `asyncpg` URL sanitizer), `database.py` (async engine + lazy init), `security.py` (`bcrypt` + HS256 JWT + RBAC guards), `seed.py` (demo data/users) |
| `backend/app/models/` | SQLAlchemy ORM models: `User`, `DamageTicket`, `TicketReport` + enums (`UserRole`, `TicketStatus`, `RoadTier`, `SeverityLevel`) |
| `backend/app/routers/` | Modular REST endpoints: `auth.py`, `reports.py` (image + class-grouped video), `tickets.py` (CRUD, status RBAC, nearby-bundle, proof-of-repair), `analytics.py`, `demo.py` |
| `backend/app/services/` | `ml_client.py` (async `httpx` client with retries & `409 → /detect/video/jobs` polling), `ticket_service.py` (Haversine `<20m` dedup, priority scoring) |
| `backend/Dockerfile` | Multi-stage `python:3.11-slim` production build, non-root `appuser` (UID `10001`), built-in `/api/v1/health` probe |
| `frontend/src/app/` | Next.js App Router pages: `/`, `/login`, `/register`, `/citizen`, `/authority`, `/profile`, plus custom `icon.svg`, `favicon.ico`, `apple-icon.png` |
| `frontend/src/components/` | `citizen/` (ImageReportForm, VideoReportForm, LocationPickerMap, TicketTracker), `authority/` (CityDefectMap, AnalyticsOverview, TicketQueueTable, TicketDetailDrawer), `auth/` (AuthProvider, AppAuthGate) |
| `frontend/Dockerfile` | 3-stage `node:20-alpine` standalone build (`deps` → `builder` → `runner`), `NEXT_PUBLIC_API_BASE_URL=/`, non-root `nextjs` (UID `10001`) |
| `k8s/` & `k8s/monitoring/` | Complete Kubernetes manifests (`namespace`, `configmap`, `secret-template`, `resource-quota`, `deployment`, `service`, `ingress`, `hpa`, `network-policy`, `rbac-jenkins`) + `kube-prometheus-stack` values, `ServiceMonitor`, 9 alert rules, and Grafana dashboard ConfigMaps |
| `infra/aws-k8s/` & `infra/aws-cicd/` | Terraform IaC managing all 4 EC2 instances, IAM roles, Security Groups, ECR repositories, and HTTPS CloudFront distribution |
| `Jenkinsfile` | 13-stage automated CI/CD pipeline (checkout → lint → unit & integration tests → Docker build → ECR push → RBAC K8s rollout → health check → auto-rollback) |

---

## 3. Real-World Engineering Challenges Diagnosed & Solved

During integration and production deployment, six non-trivial engineering defects were discovered through live testing and resolved permanently:

1. **Vercel 4.5 MB Payload Limit (`HTTP 413 FUNCTION_PAYLOAD_TOO_LARGE`):** Testing the 9.78 MiB sample road video against the legacy Vercel deployment failed immediately at Vercel's edge due to its 4.5 MB serverless limit and function timeout. *Fix:* Containerized the full stack and deployed to AWS Kubernetes behind Ingress-NGINX configured with `proxy-body-size: 60m` and `proxy-read-timeout: 300s`.
2. **Synchronous Video Endpoint Rejection (`HTTP 409 Conflict`):** The deployed YOLO ML server enforces `RDD_ASYNC_VIDEO_ONLY=1`, rejecting `POST /detect/video` with `409 Conflict`. *Fix:* Upgraded `MLClient.detect_video()` to detect `409`, automatically submit to `POST /detect/video/jobs` (`202 Accepted`), and poll `GET /detect/video/jobs/{job_id}` every `2.5s` until completion.
3. **Video Ticket Flooding (104 Duplicate Ticket Entries from 1 Video):** The original backend perturbed GPS coordinates per track (`idx * 0.00005`, ~7.2m per step) and appended every deduplicated track to the response list — turning 1 video into ~35 tickets and 104 duplicate UI rows. *Fix:* Refactored `report_video_damage()` to group all tracks by damage class (`D00`, `D10`, `D20`, `D40`) and deduplicate returned ticket IDs, cleanly reducing 104 tracked detections into **2 unique tickets** (`RD-2026-0008` and `RD-2026-0009`).
4. **Cross-Node Pod Networking on AWS (`Calico VXLAN` & `NetworkPolicy`):** After expanding to 2 worker nodes, AWS EC2 Source/Destination Check dropped unencapsulated cross-node pod traffic to CoreDNS, and `hostNetwork` Ingress-NGINX traffic crossed nodes using VPC/VXLAN IPs. *Fix:* Patched Calico `Installation` to always-on `encapsulation: VXLAN` and updated `k8s/network-policy.yaml` to permit private cluster VPC/VXLAN CIDRs (`172.31.0.0/16`, `192.168.0.0/16`).
5. **Expiring Private ECR Credentials on Kubernetes Nodes:** Static Kubernetes `imagePullSecrets` expire after 12 hours. *Fix:* Configured kubelet's official `credentialprovider.kubelet.k8s.io/v1` plugin (`/usr/local/bin/ecr-credential-provider`) backed by the EC2 IAM Instance Profile (`roadwatch-k8s-role`), auto-refreshing tokens every `6h` with zero static keys.
6. **Multi-Replica Database Persistence:** Local SQLite PVCs restrict concurrent writers to a single node. *Fix:* Migrated the live cluster secret (`roadwatch-secrets`) to managed **Neon PostgreSQL (`ap-southeast-1`)** via `asyncpg` SSL pooling, verified across both running `roadwatch-backend` replicas.

---

## 4. Walkthrough of All Five Core Features (With Live Screenshots)

### Feature 1: Role-Based Authentication & Security (`CITIZEN` & `OFFICIAL`)
RoadWatch secures all portal routes behind `/login` and `/register`. Citizens self-register with `bcrypt`-hashed passwords (`POST /api/v1/auth/register`), while municipal officials (`official@rda.gov.pk`) sign in to receive an HS256 JWT granting access to the Authority Command Dashboard and RBAC-protected status transitions. Attempting to register as `OFFICIAL` publicly is rejected with `HTTP 403`, and unauthenticated or citizen attempts to change ticket status are blocked with `401`/`403`.

![RoadWatch Sign In Page](images/01-login-page.png)
*Figure 1: RoadWatch Sign-In screen (`https://d7wo3mfkaafg6.cloudfront.net/login`) supporting Municipal Officials (`official@rda.gov.pk`) and Citizen Reporters.*

---

### Feature 2: AI Road Damage Image Reporting & Interactive GIS Pinning
Citizens upload road surface photos (JPEG/PNG/WebP, up to 10 MB) and pinpoint exact defect coordinates using the interactive Leaflet map or browser GPS. The backend forwards the image to YOLO (`POST /detect`), extracts bounding boxes, damage classes (`D00`–`D40`), and severity scores, checks for existing open tickets within 20 meters using the Haversine formula, and either creates a new prioritized ticket or merges the report into the existing ticket while boosting its priority score.

![Citizen Portal Image Report Form](images/02-citizen-image-report.jpg)
*Figure 2: Citizen Reporting & Tracking Portal — Image Damage Report form with drag-and-drop uploader, road tier selector, and interactive Leaflet GIS map.*

---

### Feature 3: Automated Multi-Frame Video Inspection & Class-Grouped Ticket Generation
Inspectors or citizens upload dashcam clips (MP4/MOV/AVI/MKV, up to 50 MB) with configurable frame sampling stride (`frame_stride = 2`) and corridor GPS coordinates. The backend submits the clip asynchronously to the YOLO ML server (`/detect/video/jobs`), tracks recurring observations across frames to eliminate frame-to-frame double counting, and consolidates all detected tracks into **1 prioritized ticket per unique damage class**.

![Citizen Portal Video Inspection Upload](images/03-citizen-video-upload.jpg)
*Figure 3: Video Inspection tab (`https://d7wo3mfkaafg6.cloudfront.net/citizen?tab=video`) with `Sample_pothole_Video_(1).mp4` (9.78 MB, 27.7s) loaded alongside the corridor GIS map.*

![Video Inspection Complete Results](images/04-video-inspection-results.png)
*Figure 4: Live Video Inspection results — 346/692 frames analyzed, 104 unique damages tracked (559% duplication ratio), cleanly consolidated into **2 tickets**: `RD-2026-0008` (D40 Pothole, High, Priority 78.7) and `RD-2026-0009` (D10 Transverse Crack, Medium, Priority 42.6).*

---

### Feature 4: Live Citizen Ticket Tracking & Authority GIS Prioritization
Citizens enter any Ticket Code (e.g., `RD-2026-0002`, `RD-2026-0008`) or numeric ID in **Track My Report** to inspect live repair lifecycle status (`PENDING` → `IN_PROGRESS` → `NEEDS_REVIEW` → `RESOLVED`), priority score, and inspection media. Municipal officials use the Authority Dashboard to filter defects on the interactive citywide map, review Recharts severity/status analytics, bundle nearby corridor tickets (`/nearby-bundle`), and verify completed repairs with AI proof-of-repair.

![Citizen Ticket Status Tracker](images/05-ticket-tracker.png)
*Figure 5: Citizen Ticket Tracker (`Track My Report`) allowing real-time lookup by RoadWatch Ticket Code or numeric ID.*

---

### Feature 5: Automated 13-Stage CI/CD, Self-Managed Kubernetes & Real-Time Observability
Every `git push` to `main` triggers Jenkins via GitHub webhook to run syntax checks, unit tests, and integration tests, build multi-stage Docker images, tag them `<build>-<sha>`, push to private AWS ECR, deploy via least-privilege Kubernetes RBAC, verify live health checks, and automatically roll back on failure. Prometheus continuously scrapes all 3 Kubernetes nodes, Jenkins EC2 (`:9100` & `/prometheus`), and FastAPI (`/metrics`), feeding **27 Grafana dashboards** and **9 Alertmanager rules**, while **Headlamp** provides a live Kubernetes web dashboard at `/k8s/`.

![Jenkins CI/CD Pipeline Builds](images/06-jenkins-cicd-pipeline.png)
*Figure 6: Jenkins `roadwatch-cicd` pipeline showing automated GitHub webhook builds passing (#8 and #9) across all 13 CI/CD stages.*

![Headlamp Kubernetes Cluster Dashboard](images/07-kubernetes-headlamp-dashboard.png)
*Figure 7: Headlamp Kubernetes Dashboard (`https://d7wo3mfkaafg6.cloudfront.net/k8s/c/main/`) verifying **3/3 Nodes Ready (100%)**, **37/37 Pods Running (100%)**, 4.1% CPU, and 30.5% RAM utilization across 15.04 GB cluster RAM.*

![Grafana Node Exporter Monitoring Dashboard](images/08-grafana-monitoring-dashboard.jpg)
*Figure 8: Live Grafana `Node Exporter / Nodes` dashboard (`https://d7wo3mfkaafg6.cloudfront.net/grafana`) visualizing real-time EC2 CPU usage, load averages, and memory telemetry.*

---

## 5. User Manual, Installation & Operations Tutorial

### 5.1 Accessing the Live Deployed System (Zero Local Setup)
1. **RoadWatch Web Portal:** Open `https://d7wo3mfkaafg6.cloudfront.net/` in Chrome, Edge, or Firefox.
2. **Sign In / Register:** Use `official@rda.gov.pk` (Authority Dashboard) or register a Citizen account.
3. **Submit Photo or Video:** Use **Citizen Portal → Report Road Damage** (photo) or **Video Inspection** (MP4 clip), pin location on the map, and submit.
4. **Track Ticket:** Open **Track My Report**, enter your Ticket Code (e.g., `RD-2026-0008`), and click **Check Status**.
5. **Explore Interactive API:** Open `https://d7wo3mfkaafg6.cloudfront.net/docs` to test any REST endpoint directly in Swagger UI.

### 5.2 Running Locally via Docker Compose (3 Commands)
Prerequisites: **Git** and **Docker Desktop**.
```bash
git clone https://github.com/Saad-i514/Dump-Detection.git
cd Dump-Detection
cp .env.prod.example .env
# Optional: set DATABASE_URL in .env to a PostgreSQL URL (defaults to SQLite)
docker compose up --build
```
Local URLs: Frontend `http://localhost/`, Swagger Docs `http://localhost/docs`, Health `http://localhost/api/v1/health`.

### 5.3 Running Locally Inside VS Code / IDE (Without Docker)
**Terminal 1 — FastAPI Backend (Python 3.11+):**
```bash
cd backend
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# Linux / macOS:      source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
**Terminal 2 — Next.js Frontend (Node.js 20+):**
```bash
cd frontend
npm ci
# Windows PowerShell: $env:NEXT_PUBLIC_API_BASE_URL="http://localhost:8000"
# Linux / macOS:      export NEXT_PUBLIC_API_BASE_URL="http://localhost:8000"
npm run dev
# Open http://localhost:3000
```

### 5.4 Accessing Monitoring, Kubernetes UI & Emergency Rollback
- **Grafana (`https://d7wo3mfkaafg6.cloudfront.net/grafana`):** Username `admin`; retrieve password on Control Plane via `sudo cat /root/grafana-admin-pass`.
- **Headlamp (`https://d7wo3mfkaafg6.cloudfront.net/k8s/`):** Generate a 24-hour login token:
  ```bash
  ssh -i ~/.ssh/roadwatch-deploy-key.pem ubuntu@13.229.211.141 \
    "kubectl -n kubernetes-dashboard create token dashboard-admin --duration=24h"
  ```
- **Manual Emergency Rollback:**
  ```bash
  kubectl -n roadwatch rollout undo deployment/roadwatch-backend
  kubectl -n roadwatch rollout undo deployment/roadwatch-frontend
  ```

---

## 6. Validation & Test Case Execution Report

Every functional feature, API route, database integration, CI/CD stage, Kubernetes control, and monitoring target was verified with automated and live end-to-end tests.

| Test ID | Module / Layer | Test Input & Procedure | Expected Output | Observed Result | Status |
| --- | --- | --- | --- | --- | --- |
| **TC-01** | Citizen Registration (`test_auth.py`) | `POST /api/v1/auth/register` with new email, duplicate email, `role="OFFICIAL"`, and invalid payload | `201 Created`, `409 Conflict`, `403 Forbidden`, `422 Unprocessable Entity` | All 4 HTTP status codes matched exactly | **PASS** |
| **TC-02** | JWT Login & `/auth/me` (`test_auth.py`) | Login via `/auth/login` & `/auth/token`; call `/auth/me` with valid, missing, invalid, expired, and inactive tokens | Valid token → `200 OK` + user profile; all invalid/expired/inactive → `401` | 8/8 JWT authentication & session assertions passed | **PASS** |
| **TC-03** | RBAC Status Guard (`test_auth.py`) | `PATCH /api/v1/tickets/2/status` unauthenticated, as `CITIZEN`, and as `OFFICIAL` | Unauth → `401`; `CITIZEN` → `403`; `OFFICIAL` → `200 OK` | `401`, `403`, and `200` verified | **PASS** |
| **TC-04** | Priority Scoring (`test_backend.py`) | Highway (`+20`), severity `0.8` (`*70=56`), 1 report (`+0`) | `priority_score == 76.0`, `severity_level == "High"` | Exact score `76.0` (`High`) verified | **PASS** |
| **TC-05** | Async Video Polling (`test_video_async.py`) | Mock ML returns `409` on `/detect/video`, `202` on `/detect/video/jobs`, then `processing` → `completed` | `MLClient` switches to `/detect/video/jobs` and polls until `completed` | Passed: 2 POSTs + 2 GET polls, returned valid summary | **PASS** |
| **TC-06** | Video Class Grouping (`test_video_async.py`) | 6 tracked detections (5 `D40` Potholes + 1 `D10` Transverse Crack) submitted to `/api/v1/reports/video` | Exactly **2 unique tickets** (`D40`, `D10`), zero duplicate IDs | `len(tickets) == 2`, codes `{"D40", "D10"}` verified | **PASS** |
| **TC-07** | Live 9.78 MB Video E2E | Upload `Sample_pothole_Video_(1).mp4` (692 frames, 27.7s, `stride=2`) via live CloudFront UI | `HTTP 200`, 346 frames processed, 104 unique damages grouped into 2 tickets | `HTTP 200` (75.8s): `RD-2026-0008` (Pothole 78.7) & `RD-2026-0009` (Crack 42.6) — Fig. 4 | **PASS** |
| **TC-08** | Neon PostgreSQL Live Sync | Switch `roadwatch-secrets` to Neon `ap-southeast-1` pooler URL & restart `roadwatch-backend` | Pods connect via `asyncpg` SSL, retain existing tickets/users, `/health` = `connected` | Verified in pod logs (`ep-bold-salad-bipkccga-pooler...neon.tech/neondb`, 7 tickets, 8 users) | **PASS** |
| **TC-09** | Frontend Standalone Build | `NEXT_PUBLIC_API_BASE_URL=/ npm run build` with `output: "standalone"` & custom favicons | Clean TypeScript & Turbopack build, 0 errors, `/icon.svg` & `/favicon.ico` generated | Compiled in 12.1s, 11/11 static pages & favicons built | **PASS** |
| **TC-10** | Jenkins 13-Stage CI/CD | Push commit to `Saad-i514/Dump-Detection` `main` | GitHub webhook `200 OK`; Jenkins runs all 13 stages → ECR push → K8s rollout → health check | Webhook `200 OK`; Builds #6, #8, #9 completed `Finished: SUCCESS` (Fig. 6) | **PASS** |
| **TC-11** | Kubelet ECR Provider | Worker 1 & Worker 2 pull private ECR images without `imagePullSecrets` | `ecr-credential-provider` refreshes 6h token via IAM role; pods pull & run | Images pulled in ~100ms; `roadwatch-backend` (2/2) & `roadwatch-frontend` (2/2) `Running` | **PASS** |
| **TC-12** | K8s RBAC Least Privilege | Run `kubectl auth can-i` using `jenkins-deployer` kubeconfig | `update deployments` in `roadwatch` = `yes`; `delete pods` in `kube-system` = `no` | `roadwatch` allowed, `kube-system` explicitly denied | **PASS** |
| **TC-13** | Calico VXLAN & CloudFront | Request `/`, `/docs`, `/api/v1/health`, `/grafana/api/health`, `/k8s/` via `https://d7wo3mfkaafg6.cloudfront.net` | All 5 routes return `HTTP 200` over HTTPS; `/metrics` remains internal-only | All 5 routes verified `HTTP 200` (0.20s–0.76s) | **PASS** |
| **TC-14** | Prometheus & Alert Rules | Query Prometheus `/api/v1/targets` and `/api/v1/rules` via ClusterIP | All 3 K8s `node-exporter`s, `jenkins-metrics`, `jenkins-node-exporter`, `roadwatch-backend` = `up`; 9 rules loaded | All targets `up`; all 9 alert rules active across 3 rule groups | **PASS** |
| **TC-15** | Grafana Persistence | Query Grafana `/grafana/api/search` & inspect `monitoring-grafana` PVC | `2Gi` PVC `Bound`; 27 dashboards auto-loaded including custom RoadWatch & Jenkins dashboards | 27 dashboards verified; live node metrics confirmed (Fig. 8) | **PASS** |
| **TC-16** | Headlamp Kubernetes UI | Sign in at `https://d7wo3mfkaafg6.cloudfront.net/k8s/` with `dashboard-admin` token | Displays 3/3 Ready nodes, all pods, and live CPU/RAM metrics | 3/3 Nodes Ready, 37/37 Pods Running, 4.1% CPU, 30.5% RAM (Fig. 7) | **PASS** |

---

## 7. Conclusion & Future Production Roadmap

RoadWatch demonstrates a complete, end-to-end Software Construction and Cloud DevOps solution — moving from problem analysis and UML design in Phase 2 to a live, tested, HTTPS-secured, multi-node Kubernetes deployment with full CI/CD and observability in Phase 3.

For future enterprise scaling beyond this academic deployment (Phase 11 roadmap), the architecture is cleanly prepared to add:
1. **3-Node Kubernetes Control-Plane HA** across 3 AWS Availability Zones behind an AWS Network Load Balancer (`:6443`) to remove the single control-plane SPOF.
2. **AWS ALB Multi-Worker Origin** in front of CloudFront for automatic cross-worker failover.
3. **Automated `etcd` S3 Snapshots** and **Grafana Loki + Promtail** centralized log aggregation.
