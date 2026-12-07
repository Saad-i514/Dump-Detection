# PHASE 3: Final Implementation Report and Demonstration

| Field | Details |
| --- | --- |
| **Institution** | Military College of Signals (MCS), NUST — Rawalpindi |
| **Course** | Software Construction (BESE-30ABC, Fall 2026) |
| **Instructor** | Snr. Lec. Fawad Khan |
| **Targeted CLO** | CLO 3 — Bloom's Taxonomy Level: C3 (Apply) [10 Marks] |
| **Project Title** | **RoadWatch** — AI-Assisted Road Damage Detection, GIS Prioritization & Cloud DevOps Platform |
| **Live Production URL** | `https://d7wo3mfkaafg6.cloudfront.net/` |
| **Swagger API Docs** | `https://d7wo3mfkaafg6.cloudfront.net/docs` |
| **Grafana Monitoring** | `https://d7wo3mfkaafg6.cloudfront.net/grafana` |
| **Kubernetes Dashboard** | `https://d7wo3mfkaafg6.cloudfront.net/k8s/` |

---

## 1. Implementation Overview

RoadWatch was implemented as a modular, containerized, cloud-native web application integrating:
- **Backend (`backend/`):** Python 3.11 + **FastAPI** + async **SQLAlchemy** connected to **Neon PostgreSQL** (`ap-southeast-1`), JWT/bcrypt RBAC authentication, async YOLO ML inference client with automatic `409 → /detect/video/jobs` polling, Haversine `< 20m` geospatial deduplication, priority scoring, and `/metrics` Prometheus instrumentation.
- **Frontend (`frontend/`):** TypeScript + **Next.js 16** (React 19, Tailwind CSS v4) featuring interactive **Leaflet** GIS maps, **Recharts** analytics, Citizen Reporting Portal (image + video + tracker), Authority Command Dashboard, and JWT Auth/Profile management.
- **DevOps & Cloud Infrastructure (`infra/aws-k8s/`, `k8s/`, `Jenkinsfile`):** Automated **Terraform** AWS 4-EC2 deployment, **13-stage Jenkins CI/CD** pipeline with automatic rollback, **3-node `kubeadm` Kubernetes** cluster (`containerd` + Calico VXLAN + kubelet ECR Credential Provider + HPA + NetworkPolicies), **AWS CloudFront HTTPS**, **Prometheus + Grafana (27 dashboards) + Alertmanager (9 rules)**, and **Headlamp** Kubernetes UI.

> *Language Note:* Implemented in Python (FastAPI) and TypeScript (Next.js) to enable native integration with the PyTorch/Ultralytics YOLO computer-vision ecosystem and modern GIS web mapping.

---

## 2. Walkthrough of the Five Core Features (With Live Screenshots)

### Feature 1: Role-Based Authentication & Security (`CITIZEN` & `OFFICIAL`)
The application enforces authentication across portal routes via `/login` and `/register`. Citizens can self-register (`POST /api/v1/auth/register`), while municipal officials (`official@rda.gov.pk`) authenticate to unlock the Authority Command Dashboard and RBAC-protected status transitions (`PATCH /api/v1/tickets/{id}/status`). Passwords are hashed with `bcrypt` and sessions use HS256 JWT Bearer tokens.

![RoadWatch Sign In Page](images/01-login-page.png)
*Figure 1: RoadWatch Sign-In screen (`https://d7wo3mfkaafg6.cloudfront.net/login`) supporting Municipal Officials and Citizen Reporters.*

---

### Feature 2: AI Road Damage Image Reporting & Interactive GIS Pinning
Citizens upload any road surface photo (JPEG, PNG, or WebP up to 10 MB), select the road tier (`Highway`, `Main Road`, `Residential`), and pin the exact GPS coordinates using the interactive Leaflet map or browser GPS. The FastAPI backend sends the image to the YOLO ML service (`POST /detect`), receives bounding boxes, class codes (`D00`, `D10`, `D20`, `D40`), and severity scores, checks for existing open tickets within 20 meters (Haversine deduplication), and creates or updates a prioritized maintenance ticket.

![Citizen Portal Image Report Form](images/02-citizen-image-report.jpg)
*Figure 2: Citizen Reporting & Tracking Portal — Image Damage Report form with drag-and-drop photo uploader and interactive Leaflet GIS map.*

---

### Feature 3: Automated Multi-Frame Video Inspection & Class-Grouped Ticket Generation
Road survey teams or citizens can upload dashcam/inspection videos (MP4/MOV/AVI/MKV, up to 50 MB) with configurable frame sampling stride (`frame_stride = 2` default) and corridor GPS coordinates. Because the ML service enforces asynchronous video processing (`RDD_ASYNC_VIDEO_ONLY=1`), `MLClient.detect_video()` automatically detects `HTTP 409`, submits the clip to `POST /detect/video/jobs`, polls `status_url` until completion, and groups all tracked detections by damage class so **one video generates at most 1 ticket per unique damage class** (eliminating duplicate ticket spam).

![Citizen Portal Video Inspection Upload](images/03-citizen-video-upload.jpg)
*Figure 3: Video Inspection tab (`https://d7wo3mfkaafg6.cloudfront.net/citizen?tab=video`) with `Sample_pothole_Video_(1).mp4` (9.78 MB, 27.7s) loaded alongside the Leaflet corridor map.*

![Video Inspection Complete Results](images/04-video-inspection-results.png)
*Figure 4: Live Video Inspection results — 346/692 frames processed, 104 unique damages tracked (559% duplication ratio), cleanly consolidated into **2 tickets** (`RD-2026-0008` Pothole High 78.7 and `RD-2026-0009` Transverse Crack Medium 42.6).*

---

### Feature 4: Live Citizen Ticket Tracking & Authority Prioritization
Citizens can look up any ticket by code (e.g., `RD-2026-0002`, `RD-2026-0008`) or numeric ID to view real-time repair status (`PENDING` → `IN_PROGRESS` → `NEEDS_REVIEW` → `RESOLVED`), priority score, and inspection imagery. Officials access the Authority Dashboard for citywide defect maps, Recharts analytics (`/api/v1/analytics/*`), corridor work-order bundling (`/nearby-bundle`), and AI proof-of-repair verification.

![Citizen Ticket Status Tracker](images/05-ticket-tracker.png)
*Figure 5: Citizen Ticket Tracker interface (`Track My Report`) for checking live repair progress by RoadWatch Ticket Code or ID.*

---

### Feature 5: Automated 13-Stage CI/CD, Self-Managed Kubernetes & Real-Time Observability
Every `git push` to `main` triggers Jenkins via GitHub webhook to run tests, build multi-stage Docker images, push to AWS ECR, perform a zero-downtime rolling update across Kubernetes worker nodes, verify health checks, and automatically roll back on failure. Infrastructure, cluster health, Jenkins metrics, and FastAPI HTTP telemetry are continuously visualized in **Grafana** and managed in **Headlamp**.

![Jenkins CI/CD Pipeline Builds](images/06-jenkins-cicd-pipeline.png)
*Figure 6: Jenkins `roadwatch-cicd` pipeline showing automated GitHub webhook builds passing (#8 and #9) after deploying updates to Kubernetes.*

![Headlamp Kubernetes Cluster Dashboard](images/07-kubernetes-headlamp-dashboard.png)
*Figure 7: Headlamp Kubernetes Dashboard (`https://d7wo3mfkaafg6.cloudfront.net/k8s/c/main/`) confirming **3/3 Nodes Ready (100%)**, **37/37 Pods Running (100%)**, 4.1% CPU, and 30.5% RAM utilization across 15.04 GB cluster memory.*

![Grafana Node Exporter Monitoring Dashboard](images/08-grafana-monitoring-dashboard.jpg)
*Figure 8: Live Grafana `Node Exporter / Nodes` dashboard (`https://d7wo3mfkaafg6.cloudfront.net/grafana`) visualizing real-time EC2 CPU usage, load averages, and memory metrics scraped by Prometheus.*

---

## 3. User Manual & Setup Tutorial

### 3.1 Using the Live Deployed System (No Installation Required)
1. Open **https://d7wo3mfkaafg6.cloudfront.net/** in any modern browser.
2. Sign in with an existing account (e.g., demo official `official@rda.gov.pk` or citizen account) or click **Create an account** to register a new Citizen profile.
3. **Report a Photo:** Go to **Citizen Portal → Report Road Damage**, upload a road photo, click on the map (or **Use My Current GPS**), select road tier, and click **Submit & Analyze Damage**.
4. **Analyze a Video:** Switch to **Video Inspection**, upload an MP4/MOV clip (up to 50 MB), pin the corridor location, and click **Upload & Process Video**.
5. **Track a Ticket:** Switch to **Track My Report**, enter your Ticket Code (e.g., `RD-2026-0008`), and click **Check Status**.
6. **Explore API Docs:** Visit **https://d7wo3mfkaafg6.cloudfront.net/docs** for interactive Swagger API testing.

### 3.2 Running Locally via Docker Compose (Recommended)
Prerequisites: **Git** and **Docker Desktop**.
```bash
git clone https://github.com/Saad-i514/Dump-Detection.git
cd Dump-Detection
cp .env.prod.example .env
# Optional: set DATABASE_URL in .env to your Neon PostgreSQL URL (defaults to SQLite)
docker compose up --build
```
Access locally at:
- **Frontend:** `http://localhost/`
- **Backend Swagger Docs:** `http://localhost/docs`
- **Health Check:** `http://localhost/api/v1/health`

### 3.3 Running Locally Inside VS Code / IDE (Without Docker)
**Terminal 1 — Backend (Python 3.11+):**
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate   |   Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
**Terminal 2 — Frontend (Node.js 20+):**
```bash
cd frontend
npm ci
# Windows PowerShell: $env:NEXT_PUBLIC_API_BASE_URL="http://localhost:8000"
# Linux/macOS:        export NEXT_PUBLIC_API_BASE_URL="http://localhost:8000"
npm run dev
# Open http://localhost:3000
```

---

## 4. Implementation Validation & Test Cases

The system was validated at every layer — unit tests, FastAPI ASGI integration tests, live end-to-end video inference, CI/CD automation, Kubernetes orchestration, and Prometheus/Grafana telemetry.

| Test ID | Module / Layer | Test Scenario & Sample Input | Expected Result | Observed Result | Status |
| --- | --- | --- | --- | --- | --- |
| **TC-01** | Auth & Registration (`test_auth.py`) | `POST /api/v1/auth/register` with valid citizen email, duplicate email, and `role="OFFICIAL"` attempt | `201 Created` for valid citizen; `409 Conflict` for duplicate; `403 Forbidden` for `OFFICIAL` self-registration | `201`, `409`, `403`, and `422` (invalid payload) all matched exactly | **PASS** |
| **TC-02** | JWT Login & Session (`test_auth.py`) | `POST /api/v1/auth/login` (JSON), `/auth/token` (OAuth2), `GET /api/v1/auth/me` with valid/missing/invalid/expired tokens | Valid tokens return `200 OK` + user profile; missing/invalid/expired/inactive return `401 Unauthorized` | All 8/8 auth & session assertions passed | **PASS** |
| **TC-03** | RBAC Enforcement (`test_auth.py`) | `PATCH /api/v1/tickets/2/status` called unauthenticated, as `CITIZEN`, and as `OFFICIAL` | Unauthenticated → `401`; `CITIZEN` → `403`; `OFFICIAL` → `200 OK` | `401`, `403`, and `200` verified cleanly | **PASS** |
| **TC-04** | Async ML Video Polling (`test_video_async.py`) | Mocked ML server returns `409` on `/detect/video`, `202` on `/detect/video/jobs`, then `processing` → `completed` | `MLClient.detect_video()` automatically falls back to `/detect/video/jobs` and returns final `result` | Passed: 2 POSTs (`/detect/video`, `/detect/video/jobs`) + 2 GET polls | **PASS** |
| **TC-05** | Video Class Grouping (`test_video_async.py`) | 6 tracked detections (5 `D40` Potholes + 1 `D10` Transverse Crack) submitted to `/api/v1/reports/video` | Exactly **2 unique tickets** returned (`D40` and `D10`), zero duplicate ticket IDs | `len(tickets) == 2`, codes `{"D40", "D10"}`, unique IDs verified | **PASS** |
| **TC-06** | Live End-to-End Video Upload | Upload `Sample_pothole_Video_(1).mp4` (9.78 MiB, 1280×720, 27.7s, `stride=2`) via UI / `POST /api/v1/reports/video` | `HTTP 200`, 346/692 frames processed, 104 unique damages grouped into 2 tickets (`D40` + `D10`) | `HTTP 200`: `RD-2026-0008` (Pothole, 78.7) & `RD-2026-0009` (Transverse Crack, 42.6) — see Fig. 4 | **PASS** |
| **TC-07** | Neon PostgreSQL Persistence | Update in-cluster `roadwatch-secrets` to Neon `ap-southeast-1` pooler URL & restart backend | Backend connects via `asyncpg` SSL, preserves existing records, returns `database: "connected"` | Confirmed in pod logs (`ep-bold-salad-bipkccga-pooler...neon.tech/neondb`, 7 tickets, 8 users) | **PASS** |
| **TC-08** | Next.js Production Build | `NEXT_PUBLIC_API_BASE_URL=/ npm run build` with `output: "standalone"` | Clean TypeScript & Turbopack build generating all routes + SVG/ICO/Apple favicons | Compiled in 12.1s, 11/11 static pages & icons generated, zero errors | **PASS** |
| **TC-09** | Jenkins 13-Stage CI/CD | Push commit to `Saad-i514/Dump-Detection` `main` | GitHub webhook returns `200 OK`, Jenkins runs tests → Docker build → ECR push → K8s rollout → health check | Webhook `200 OK`; Builds #6, #8, #9 completed `Finished: SUCCESS` (see Fig. 6) | **PASS** |
| **TC-10** | Kubelet ECR Credential Provider | Pull private ECR images on Worker 1 & Worker 2 without `imagePullSecrets` | `ecr-credential-provider` returns 6h auto-refreshing ECR auth via EC2 IAM role; pods pull & start | Images pulled in ~100ms; `roadwatch-backend` (2/2) & `roadwatch-frontend` (2/2) `Running` | **PASS** |
| **TC-11** | Kubernetes RBAC Isolation | Test `jenkins-deployer` kubeconfig with `kubectl auth can-i` | Allowed `update deployments` in `roadwatch`; denied `delete pods` in `kube-system` | `roadwatch` → `yes`; `kube-system` → denied | **PASS** |
| **TC-12** | Multi-Node Calico VXLAN & CloudFront | Request `/`, `/docs`, `/api/v1/health`, `/grafana/api/health`, `/k8s/` via `https://d7wo3mfkaafg6.cloudfront.net` | All 5 routes return `HTTP 200` over HTTPS; `/metrics` remains internal-only | All 5 routes verified `HTTP 200` (0.20s–0.76s) | **PASS** |
| **TC-13** | Prometheus, Grafana & Alerts | Query Prometheus `/api/v1/targets`, `/api/v1/rules`, and Grafana `/api/search` | All infrastructure, K8s, Jenkins, and FastAPI targets `up`; 9 alert rules loaded; 27 dashboards persisted | `node-exporter` (3/3), `jenkins-metrics`, `jenkins-node-exporter`, `roadwatch-backend` all `up`; 9 alerts & 27 dashboards verified | **PASS** |
| **TC-14** | Headlamp Web UI & Cluster Health | Sign in to `https://d7wo3mfkaafg6.cloudfront.net/k8s/` with `dashboard-admin` Bearer token | Cluster overview displays 3/3 Ready nodes and all running pods | Verified 3/3 Nodes Ready, 37/37 Pods Running (see Fig. 7) | **PASS** |

---

## 5. Conclusion

RoadWatch successfully fulfills all Phase 2 and Phase 3 objectives — delivering a fully functional, tested, and publicly accessible AI road damage detection platform backed by production-grade AWS, Terraform, Docker, Kubernetes, Jenkins CI/CD, and Prometheus/Grafana DevOps engineering.
