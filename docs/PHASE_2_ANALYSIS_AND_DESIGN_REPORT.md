# PHASE 2: Comprehensive Analysis and Design Report

| Field | Details |
| --- | --- |
| **Institution** | Military College of Signals (MCS), NUST — Rawalpindi |
| **Course** | Software Construction (BESE-30ABC, Fall 2026) |
| **Instructor** | Snr. Lec. Fawad Khan |
| **Targeted CLO** | CLO 2 — Bloom's Taxonomy Level: C3 (Apply) [10 Marks] |
| **Project Title** | **RoadWatch** — AI-Assisted Road Damage Detection, GIS Prioritization & Cloud DevOps Platform |
| **Repository** | `https://github.com/Saad-i514/Dump-Detection` (Branch: `main`) |
| **Live Production URL** | `https://d7wo3mfkaafg6.cloudfront.net/` |
| **Swagger OpenAPI Docs** | `https://d7wo3mfkaafg6.cloudfront.net/docs` |

---

## 1. Executive Summary & Architectural Context

Municipal road networks suffer from rapid surface deterioration — potholes, alligator cracking, and longitudinal/transverse fissures — that directly cause traffic congestion, vehicle damage, and road accidents. Traditional civic reporting workflows rely on manual citizen complaints, unstructured phone calls, or periodic manual road surveys. These approaches suffer from four critical engineering failures:

1. **Unverified & Subjective Reports:** Citizens submit blurry or non-road photos without objective severity measurements, forcing engineers to manually triage every submission.
2. **Duplicate Ticket Flooding:** Dozens of commuters report the exact same pothole along a busy highway, creating redundant work orders and wasting municipal dispatch budgets.
3. **Lack of Data-Driven Prioritization:** Minor residential cracks are often queued ahead of critical highway potholes because no automated scoring formula combines defect severity, road importance, and citizen report frequency.
4. **No Proof-of-Repair Accountability:** Contractors mark tickets as completed without objective verification that the road surface defect was actually fixed.

**RoadWatch** solves all four challenges through an integrated, cloud-native software architecture combining:
- A **Next.js 16 + Leaflet GIS Web Application** for Citizens and Municipal Authorities.
- An asynchronous **FastAPI Backend** performing geospatial deduplication, priority scoring, corridor bundling, and JWT Role-Based Access Control (RBAC).
- An external **Ultralytics YOLO Computer Vision Service** performing object detection on images and asynchronous multi-frame IoU tracking on dashcam videos.
- A **Neon PostgreSQL** managed cloud database (`ap-southeast-1`) storing normalized relational records.
- A **4-EC2 AWS Kubernetes (`kubeadm` + `containerd`) + Jenkins CI/CD + Terraform + CloudFront + Prometheus/Grafana** production deployment.

### 1.1 Software Engineering Design Principles Applied
- **Separation of Concerns (4-Tier Architecture):** Presentation (Next.js), Edge/API Gateway (CloudFront + Ingress-NGINX), Application/Business Logic (FastAPI Routers & Services), AI Inference (External YOLO Service), and Data Persistence (Neon PostgreSQL) are strictly decoupled.
- **Stateless Horizontal Scalability:** Backend pods hold zero in-memory session state (using HS256 JWT tokens and external Neon PostgreSQL), allowing Kubernetes HPA to scale replicas seamlessly from 2 to 5 pods.
- **Least-Privilege Security (Defense in Depth):** Separate AWS IAM Instance Profiles, private-only Kubernetes API (`:6443`), namespaced Kubernetes RBAC (`jenkins-deployer`), Calico `NetworkPolicy` allow-lists, non-root containers (UID `10001`), and HTTPS TLS termination via CloudFront.
- **Design for Failure:** Exponential backoff retries (`1s, 2s, 4s, 6s`) on ML `429`/`503` responses, automatic `409 → /detect/video/jobs` async fallback, Kubernetes readiness/liveness probes, zero-downtime `RollingUpdate` (`maxUnavailable: 0`), and automated Jenkins `kubectl rollout undo` on failure.

---

## 2. Tools, Technologies, and Frameworks (With Engineering Rationale)

Every component in RoadWatch was selected by evaluating technical trade-offs against common industry alternatives.

| Layer / Category | Chosen Technology | Exact Purpose in RoadWatch | Why We Chose It | Why Not Common Alternatives? |
| --- | --- | --- | --- | --- |
| **IDE & Source Control** | VS Code, Git, GitHub (`Saad-i514/Dump-Detection`) | Development, integrating `Haxxan` (backend) & `Tooba` (frontend) branches onto `main`, automated push webhooks | Multi-language support, Git history traceability, native webhook integration with Jenkins | Manual zip transfers or non-webhook polling delay builds and risk code drift |
| **Frontend Framework** | **Next.js 16.4.6** (React 19, TypeScript, Tailwind CSS v4) | Citizen Portal, Authority Dashboard, Login/Register, Ticket Tracker, Profile UI | App Router, `output: "standalone"` minimal Docker image (~150 MB), compile-time TypeScript safety | Plain React CRA/SPA lacks built-in routing/standalone server optimizations; server-rendered templates lack interactive GIS responsiveness |
| **GIS & Data Viz** | **Leaflet (`react-leaflet`)** & **Recharts** | Interactive map pin-drop for GPS coordinates, citywide defect markers, severity & status charts | 100% open-source using OpenStreetMap tiles (zero API billing), responsive React components | **Google Maps API** requires credit-card billing & API key quotas |
| **Backend API** | **FastAPI** (Python 3.11, Uvicorn, Pydantic v2, `httpx`) | Async REST API (`/api/v1/*`), Swagger UI (`/docs`), multipart image/video ingestion, Prometheus `/metrics` | Native `async/await` prevents worker blocking during 60s+ ML calls; auto-generates OpenAPI 3.1 schema | **Flask/Django** are primarily synchronous (blocking threads on long ML HTTP calls) and require extra libraries for OpenAPI + schema validation |
| **Database & ORM** | **Neon PostgreSQL (`ap-southeast-1`)** + **SQLAlchemy 2.0 Async (`asyncpg`)** | Stores `users`, `damage_tickets`, and `ticket_reports` with SSL connection pooling | Supports concurrent multi-replica writes across Kubernetes worker pods in the same AWS region (`ap-southeast-1`) | **SQLite** allows only a single writer (causes lock contention across pods); **AWS RDS** adds fixed hourly compute billing |
| **Authentication** | **PyJWT** (HS256) + **bcrypt** + OAuth2 Bearer | Stateless JWT authentication, salted password hashing, `CITIZEN` vs. `OFFICIAL` RBAC | Cryptographically strong adaptive hashing (`bcrypt`) and stateless verification across replicas | Server-side sticky sessions complicate multi-pod load balancing; plaintext/MD5 passwords are insecure |
| **Computer Vision ML** | **Ultralytics YOLO (PyTorch)** (`d27aph0gu4g2ie.cloudfront.net`) | Detects `D00`, `D10`, `D20`, `D40` defects with bounding boxes, confidence, severity, and multi-frame IoU tracking | Decouples heavy CPU/GPU inference from web API; async job queue prevents HTTP gateway timeouts | Running PyTorch inside every backend pod would bloat each image by >3 GB and starve API memory |
| **Containerization** | **Docker (Multi-Stage)** + **`containerd`** (K8s Runtime) | Builds small non-root production images; runs pods natively on Kubernetes nodes | Multi-stage builds exclude compilers & dev deps; `containerd` is the official lightweight CNCF CRI runtime | **Docker Engine on K8s nodes** was deprecated (`dockershim` removed in K8s 1.24) and wastes RAM |
| **Orchestration** | **Self-Managed Kubernetes (`kubeadm` v1.31)** + **Calico VXLAN** + **Ingress-NGINX** | 3-node cluster (Control Plane + 2 Workers), HPA (2–5 pods), NetworkPolicies, RBAC, rolling updates | Hands-on mastery of real cluster internals with zero EKS control-plane fee (saves ~\$73/mo) | **Docker Compose** is single-node only (no HPA/RBAC/multi-node failover); **Vercel Serverless** blocked 9.78 MB videos with `413` (4.5 MB cap) |
| **Infrastructure as Code** | **Terraform (`>= 1.5.0`)** (`infra/aws-k8s/`, `infra/aws-cicd/`) | Provisions EC2s, IAM roles, Security Groups, ECR repos, and CloudFront with zero drift | Reproducible, auditable (`terraform plan`), easy scaling (`worker_count`), clean teardown (`terraform destroy`) | **Manual AWS Console** is error-prone and non-repeatable; **CloudFormation** is AWS-only and verbose |
| **CI/CD & Registry** | **Jenkins LTS** (Dedicated EC2) + **AWS ECR** (Private) | 13-stage automated test → build → push → K8s rollout → health check → rollback pipeline | Lives inside private VPC to reach K8s API `:6443` safely; IAM instance profiles eliminate static AWS keys | **GitHub Actions** cloud runners cannot reach a private-only `:6443` API without exposing it publicly; **Docker Hub** has pull rate limits |
| **Edge & Observability** | **AWS CloudFront** + **Prometheus** + **Grafana** + **Alertmanager** + **Headlamp** | HTTPS TLS edge (`d7wo3mfkaafg6.cloudfront.net`), 27 dashboards, 9 alerts, K8s Web UI (`/k8s/`) | Free-tier HTTPS without buying a domain; CNCF-standard pull metrics with persistent PVCs | **Datadog/New Relic** are costly commercial SaaS; **legacy `kubernetes-dashboard`** was retired/archived |

---

## 3. Functional & Non-Functional Requirements

### 3.1 Functional Requirements
- **FR-01 (Account Management & RBAC):** Users shall register as `CITIZEN`, log in via JSON or OAuth2 form to obtain a JWT, view their profile (`/auth/me`), and have privileged status updates restricted strictly to `OFFICIAL` accounts.
- **FR-02 (Image Damage Ingestion):** Citizens shall upload road images (JPEG/PNG/WebP ≤ 10 MB) with GPS coordinates and road tier, receiving YOLO bounding boxes, damage classes, severity scores, and a generated/matched ticket code.
- **FR-03 (Geospatial Deduplication):** Reports of the same primary damage class within a **20-meter Haversine radius** of an open ticket shall merge into that ticket, incrementing `report_count` and recalculating priority.
- **FR-04 (Multi-Frame Video Inspection):** Users shall upload road inspection videos (MP4/MOV/AVI/MKV ≤ 50 MB) processed asynchronously via `/detect/video/jobs`, grouping tracked damages into **at most 1 ticket per unique damage class** with zero duplicate rows.
- **FR-05 (Live Ticket Tracking & Authority GIS Dashboard):** Citizens shall track ticket status by code/ID; Officials shall view citywide GIS defect maps, analytics summaries, sorted priority queues, and corridor work-order bundles (`/nearby-bundle`).
- **FR-06 (AI Proof-of-Repair Verification):** Officials submitting an after-repair photo shall trigger YOLO verification — transitioning the ticket to `RESOLVED` if 0 defects remain, or `NEEDS_REVIEW` if defects persist.
- **FR-07 (Automated CI/CD & Observability):** Code pushes to `main` shall automatically test, containerize, push to ECR, roll out to Kubernetes, health-check, and roll back on failure, while exposing live metrics to Prometheus/Grafana.

### 3.2 Non-Functional Requirements
- **NFR-01 (Performance):** Standard REST endpoints & frontend pages shall respond in `< 1.0s` over CloudFront HTTPS; Nginx/Ingress shall support up to `60 MB` uploads and `300s` proxy timeouts for video analysis.
- **NFR-02 (Availability & Zero-Downtime):** Both backend and frontend run `2` replicas across worker nodes with `RollingUpdate (maxUnavailable: 0, maxSurge: 1)` and automated rollback.
- **NFR-03 (Scalability):** Kubernetes HPA (`autoscaling/v2`) shall automatically scale backend and frontend pods between `2` and `5` replicas when average CPU utilization exceeds `75%`.
- **NFR-04 (Security):** Zero static AWS credentials in code/images/K8s; Kubernetes API (`:6443`) and Prometheus (`:9090`) never exposed publicly; all public web traffic enforced over HTTPS (`redirect-to-https`).
- **NFR-05 (Observability):** Metrics across all 4 EC2s, Kubernetes objects, Jenkins builds, and FastAPI HTTP routes shall persist across restarts on PVCs and trigger Alertmanager rules for CPU/RAM/Disk/Pod/5xx anomalies.

---

## 4. Main Use Case Diagram & Detailed Use Case Specifications

### 4.1 Main Use Case Diagram

```mermaid
flowchart LR
    Citizen(("Citizen\nReporter"))
    Official(("Municipal\nOfficial"))
    ML(("External YOLO\nML Service"))
    Dev(("DevOps /\nDeveloper"))

    subgraph System["RoadWatch System Boundary"]
        UC1(["UC-1: Register, Login &\nRole-Based Access Control"])
        UC2(["UC-2: Submit Road Image Report\n& Geospatial Deduplication"])
        UC3(["UC-3: Submit Multi-Frame Video\nInspection & Class Grouping"])
        UC4(["UC-4: Track Ticket Status &\nAuthority GIS Prioritization"])
        UC5(["UC-5: AI Proof-of-Repair Verification\n& Cloud CI/CD Observability"])
    end

    Citizen --> UC1
    Citizen --> UC2
    Citizen --> UC3
    Citizen --> UC4

    Official --> UC1
    Official --> UC4
    Official --> UC5

    UC2 --> ML
    UC3 --> ML
    UC5 --> ML

    Dev --> UC5
```

### 4.2 Detailed Use Case Specifications (1 Per Core Feature)

#### UC-1: Citizen & Official Authentication and Role-Based Access Control
- **Actors:** Citizen Reporter, Municipal Official
- **Trigger:** User navigates to `/login` or `/register` (or authorizes in Swagger `/docs`).
- **Preconditions:** Neon PostgreSQL is connected; demo accounts (`official@rda.gov.pk`, `citizen@example.com`) are seeded on initial startup.
- **Main Success Scenario:**
  1. Citizen enters full name, email, and password (≥ 6 chars) and submits `POST /api/v1/auth/register`.
  2. Backend validates schema via Pydantic, hashes the password with `bcrypt`, assigns `role = CITIZEN`, inserts into `users`, and returns `201 Created` with an HS256 JWT (`access_token`).
  3. Existing users log in via `POST /api/v1/auth/login` (JSON) or `POST /api/v1/auth/token` (OAuth2 form); backend verifies `bcrypt` hash and returns JWT.
  4. Frontend stores session and sends `Authorization: Bearer <token>`; `GET /api/v1/auth/me` validates active user profile.
- **Alternative & Exception Flows:**
  - *Duplicate Email:* Returns `409 Conflict`.
  - *Privilege Escalation Attempt (`role="OFFICIAL"` on public register):* Blocked with `403 Forbidden`.
  - *Invalid Credentials / Expired or Inactive Token:* Returns `401 Unauthorized`.
- **Postconditions:** Authenticated user accesses role-appropriate routes (`OFFICIAL` unlocks Authority Command Dashboard & status updates).

#### UC-2: AI Road Damage Image Reporting & Geospatial Deduplication
- **Actors:** Citizen Reporter (Primary), External YOLO ML Service (Secondary)
- **Trigger:** Citizen uploads a road photo, pins GPS coordinates on Leaflet map, selects Road Tier, and clicks **Submit & Analyze Damage**.
- **Preconditions:** Image is JPEG/PNG/WebP and ≤ 10 MB; latitude ∈ [-90, 90], longitude ∈ [-180, 180].
- **Main Success Scenario:**
  1. Frontend sends multipart `POST /api/v1/reports/image` to FastAPI backend.
  2. `TicketService.validate_and_save_image()` validates MIME type/size and saves media to `/app/uploads`.
  3. `MLClient.detect_image()` posts image bytes to `https://d27aph0gu4g2ie.cloudfront.net/detect` (retrying on `429`/`503` with exponential backoff: `1s, 2s, 4s, 6s`).
  4. YOLO returns bounding boxes, damage codes (`D00`–`D40`), confidence, and severity scores.
  5. `TicketService.find_duplicate_ticket()` computes Haversine distance against all non-resolved tickets of the same primary damage class within **20 meters**.
  6. If a match exists, `report_count` increments, a new `TicketReport` attaches, and `priority_score` recalculates; otherwise a new `DamageTicket` (`RD-2026-XXXX`) is inserted.
- **Alternative & Exception Flows:**
  - *No Damage Detected (`count == 0`):* Returns `200 OK` with `damage_detected: false` (no spam ticket created).
  - *Unsupported Format / Oversized Image:* Returns `415` / `413`.
- **Postconditions:** Deduplicated, prioritized ticket is persisted in Neon PostgreSQL and rendered with annotated bounding boxes.

#### UC-3: Automated Multi-Frame Video Inspection & Class-Grouped Ticket Generation
- **Actors:** Citizen / Road Survey Operator (Primary), External YOLO ML Service (Secondary)
- **Trigger:** User selects **Video Inspection**, uploads an MP4/MOV/AVI/MKV clip (≤ 50 MB), configures `frame_stride` (1–10, default `2`), pins corridor GPS, and clicks **Upload & Process Video**.
- **Main Success Scenario:**
  1. Frontend posts multipart video to `POST /api/v1/reports/video` (allowed up to 60 MB by Ingress-NGINX).
  2. `MLClient.detect_video()` forwards the clip to `/detect/video`; upon receiving `409 Conflict` (async-only ML server), it automatically calls `POST /detect/video/jobs` (`202 Accepted`) and polls `GET /detect/video/jobs/{job_id}` every `2.5s` until `status == "completed"`.
  3. Backend groups all tracked detections (`tracks[]`) by damage class (`D00`, `D10`, `D20`, `D40`), selecting the highest-severity detection per class and preserving all class detections in `detections_json`.
  4. For each unique damage class, backend runs geospatial deduplication (`< 20m`) once at `(latitude, longitude)` — creating or updating **at most 1 ticket per class** (e.g., 104 raw tracked detections across Potholes and Transverse Cracks cleanly consolidate into **2 unique tickets**).
- **Alternative & Exception Flows:**
  - *ML Service Busy (`429`):* Automatic retry with exponential backoff.
  - *Video Job Timeout (>240s):* Returns `504 Gateway Timeout` with clear error message.
- **Postconditions:** Frame statistics, duplication ratio, class/severity totals, and unique deduplicated tickets are returned to the UI.

#### UC-4: Citizen Live Ticket Tracking & Authority GIS Prioritization
- **Actors:** Citizen Reporter, Municipal Official
- **Main Success Scenario:**
  1. Citizen opens **Track My Report**, enters a Ticket Code (e.g., `RD-2026-0008`), and queries `GET /api/v1/tickets/{code}` to inspect live status, priority score, report count, and imagery.
  2. Official opens **Authority Dashboard**, fetching `GET /api/v1/tickets/` (paginated/filtered), `GET /api/v1/analytics/summary`, severity/status/damage-type distributions, and plotting defects on the interactive Leaflet City Defect Map.
  3. Official inspects **Nearby Corridor Work-Order Bundle** (`GET /api/v1/tickets/{id}/nearby-bundle`) to dispatch one crew to repair multiple clustered defects along the same road segment.
- **Postconditions:** Transparent public tracking for citizens and optimized maintenance dispatch for municipal engineers.

#### UC-5: AI Proof-of-Repair Verification & Automated Cloud CI/CD Observability
- **Actors:** Municipal Official, DevOps Engineer
- **Main Success Scenario:**
  1. Official uploads a post-repair road photograph via `PATCH /api/v1/tickets/{id}/status` (Bearer JWT, `OFFICIAL` role required) or `POST /api/v1/tickets/{id}/resolve`.
  2. Backend invokes YOLO `detect_image()` on the after-repair photo: if `count == 0`, status updates to `RESOLVED` with `repaired_at` timestamp; if residual damage is still detected (`count > 0`), status transitions to `NEEDS_REVIEW`.
  3. For continuous operations, DevOps pushes code to GitHub → Jenkins executes all 13 CI/CD stages → deploys to Kubernetes → Prometheus/Grafana monitor infrastructure, cluster, Jenkins, and FastAPI `/metrics` with 9 automated Alertmanager rules.
- **Postconditions:** Objective AI verification prevents false repair sign-offs, and automated CI/CD + observability guarantee continuous reliability.

---

## 5. Data Model, Mathematical Algorithms & UML Class Diagram

### 5.1 Relational Database Schema (Neon PostgreSQL)

```mermaid
erDiagram
    USERS {
        int id PK
        varchar full_name
        varchar email UK
        varchar hashed_password
        varchar role "CITIZEN | OFFICIAL"
        varchar department
        boolean is_active
        timestamp created_at
    }

    DAMAGE_TICKETS {
        int id PK
        varchar ticket_code UK "RD-2026-XXXX"
        varchar primary_class_code "D00 | D10 | D20 | D40"
        varchar primary_class_name
        varchar severity_level "Low | Medium | High | Critical"
        float priority_score "0.0 to 100.0"
        float latitude
        float longitude
        varchar road_name
        varchar road_tier "highway | main_road | residential"
        varchar status "PENDING | IN_PROGRESS | NEEDS_REVIEW | RESOLVED"
        int report_count
        varchar before_image_url
        varchar after_image_url
        json detections_json
        timestamp created_at
        timestamp updated_at
    }

    TICKET_REPORTS {
        int id PK
        int ticket_id FK
        varchar source_type "CITIZEN | CCTV"
        varchar image_url
        varchar reporter_name
        timestamp created_at
    }

    DAMAGE_TICKETS ||--o{ TICKET_REPORTS : "has_evidence"
```

### 5.2 Core Algorithmic Formulas

1. **YOLO Damage Severity Score (0.0 – 1.0):**
   - Class type factors: `D00 Longitudinal Crack = 0.35`, `D10 Transverse Crack = 0.45`, `D20 Alligator Crack = 0.75`, `D40 Pothole = 1.00`.
   - Formula: `severity_score = 0.40 * sqrt(clamp(relative_area / 0.15, 0, 1)) + 0.30 * type_factor + 0.30 * confidence`.
2. **Maintenance Priority Score (0.0 – 100.0):**
   - `priority_score = min(100.0, (highest_severity * 70.0) + road_tier_weight + min(15.0, (report_count - 1) * 5.0))`
   - Road tier weights: `highway = +20.0`, `main_road = +10.0`, `residential = +0.0`.
   - Resulting severity buckets: `> 80 → Critical`, `60–80 → High`, `35–60 → Medium`, `< 35 → Low`.
3. **Geospatial Deduplication (Haversine Distance):**
   - Computes great-circle distance $d$ in meters between incoming `(lat, lon)` and every open ticket of the same `primary_class_code`; merges automatically if $d < 20.0\text{ m}$.

### 5.3 UML Class Diagram

```mermaid
classDiagram
    class User {
        +int id
        +str full_name
        +str email
        +str hashed_password
        +UserRole role
        +str department
        +bool is_active
        +datetime created_at
    }

    class DamageTicket {
        +int id
        +str ticket_code
        +str primary_class_code
        +str primary_class_name
        +SeverityLevel severity_level
        +float priority_score
        +float latitude
        +float longitude
        +str road_name
        +RoadTier road_tier
        +TicketStatus status
        +int report_count
        +str before_image_url
        +str after_image_url
        +list~dict~ detections_json
        +datetime created_at
        +datetime updated_at
    }

    class TicketReport {
        +int id
        +int ticket_id
        +SourceType source_type
        +str image_url
        +str reporter_name
        +datetime created_at
    }

    class DetectionItem {
        +int class_id
        +str code
        +str class_name
        +float confidence
        +list~float~ bbox
        +float severity_score
        +str severity_level
    }

    class TicketService {
        +validate_and_save_image(file) tuple
        +extract_primary_detection(detections) tuple
        +find_duplicate_ticket(db, code, lat, lon, radius_m) DamageTicket
        +calculate_priority_score(severity, road_tier, report_count) tuple
        +generate_ticket_code(db) str
        +haversine_distance(lat1, lon1, lat2, lon2) float
    }

    class MLClient {
        -str base_url
        -float timeout
        -float video_timeout
        -int max_retries
        +health() dict
        +detect_image(file_bytes, filename, conf) MLDetectionResponse
        +detect_video(file_bytes, filename, conf, stride) dict
        -_detect_video_async_job(client, files, data) dict
    }

    class SecurityManager {
        +hash_password(password) str
        +verify_password(plain, hashed) bool
        +create_access_token(data, expires_delta) str
        +get_current_user(token, db) User
        +require_official(user) User
    }

    DamageTicket "1" *-- "1..*" TicketReport : contains
    DamageTicket "1" o-- "0..*" DetectionItem : stores_json
    TicketService ..> DamageTicket : manages
    TicketService ..> TicketReport : creates
    TicketService ..> MLClient : invokes
    SecurityManager ..> User : authenticates
```

---

## 6. UML Sequence Diagrams

### 6.1 Sequence 1 — Image Damage Report & Geospatial Deduplication
Illustrates how a citizen's road photo flows through FastAPI validation, YOLO ML inference, Haversine deduplication, and Neon PostgreSQL persistence.

```mermaid
sequenceDiagram
    actor Citizen
    participant UI as Next.js Frontend
    participant API as FastAPI (/reports/image)
    participant SVC as TicketService
    participant ML as External YOLO ML API
    participant DB as Neon PostgreSQL

    Citizen->>UI: Upload photo + pin GPS + select road tier
    UI->>API: POST /api/v1/reports/image (multipart/form-data)
    API->>SVC: validate_and_save_image(file)
    SVC-->>API: saved path + file_bytes
    API->>ML: POST /detect (image + confidence)
    ML-->>API: 200 OK {count, detections[]}
    alt count == 0
        API-->>UI: 200 OK {damage_detected: false}
    else count > 0
        API->>SVC: find_duplicate_ticket(code, lat, lon, 20m)
        SVC->>DB: SELECT open tickets (Haversine < 20m)
        alt Duplicate Found
            API->>SVC: recalculate priority_score & increment report_count
            API->>DB: UPDATE DamageTicket + INSERT TicketReport
        else New Defect
            API->>SVC: generate_ticket_code() & calculate_priority_score()
            API->>DB: INSERT DamageTicket + INSERT TicketReport
        end
        API-->>UI: 200 OK {damage_detected: true, ticket, detections}
    end
    UI-->>Citizen: Render annotated bounding boxes & ticket code
```

### 6.2 Sequence 2 — Async Multi-Frame Video Inspection & Class Grouping
Illustrates automatic `409 Conflict` detection, asynchronous job submission (`202 Accepted`), status polling, and class-grouped ticket creation.

```mermaid
sequenceDiagram
    actor User as Citizen / Surveyor
    participant UI as Next.js Video Form
    participant API as FastAPI (/reports/video)
    participant ML as External YOLO ML API
    participant DB as Neon PostgreSQL

    User->>UI: Upload MP4 video + set stride + pin corridor GPS
    UI->>API: POST /api/v1/reports/video
    API->>ML: POST /detect/video
    ML-->>API: 409 Conflict (Async video jobs only)
    API->>ML: POST /detect/video/jobs
    ML-->>API: 202 Accepted {job_id, status_url}
    loop Every 2.5s until completed
        API->>ML: GET /detect/video/jobs/{job_id}
        ML-->>API: 200 OK {status: "processing" | "completed", result}
    end
    API->>API: Group tracked detections by damage class (D00/D10/D20/D40)
    loop For each unique damage class
        API->>DB: Geospatial dedup (<20m) → UPDATE or INSERT 1 ticket
    end
    API-->>UI: 200 OK {frames_processed, unique_damages, by_class, tickets[]}
    UI-->>User: Display summary metrics & deduplicated tickets
```

### 6.3 Sequence 3 — JWT Authentication & RBAC AI Proof-of-Repair
Demonstrates how RBAC prevents unauthorized status modifications while automating post-repair AI verification.

```mermaid
sequenceDiagram
    actor Official as Municipal Official
    participant UI as Authority Dashboard
    participant Auth as Auth Router (/auth/login)
    participant Tkt as Tickets Router (/tickets/{id}/status)
    participant ML as External YOLO ML API
    participant DB as Neon PostgreSQL

    Official->>UI: Enter official@rda.gov.pk + password
    UI->>Auth: POST /api/v1/auth/login
    Auth->>DB: SELECT user by email & verify bcrypt hash
    Auth-->>UI: 200 OK {access_token (JWT), user}
    Official->>UI: Upload after-repair photo & mark RESOLVED
    UI->>Tkt: PATCH /api/v1/tickets/{id}/status (Bearer JWT)
    Tkt->>Tkt: Verify JWT & assert role == OFFICIAL (else 403)
    Tkt->>ML: POST /detect (after-repair image)
    ML-->>Tkt: 200 OK {count}
    alt count == 0 (Clean Road)
        Tkt->>DB: UPDATE status = RESOLVED, repaired_at = now()
    else count > 0 (Residual Damage)
        Tkt->>DB: UPDATE status = NEEDS_REVIEW
    end
    Tkt-->>UI: 200 OK {updated ticket}
```

### 6.4 Sequence 4 — 13-Stage Jenkins CI/CD Pipeline & Automated Rollback
Shows the fully automated push-to-production deployment workflow across GitHub, Jenkins, AWS ECR, and Kubernetes.

```mermaid
sequenceDiagram
    actor Dev as Developer
    participant GH as GitHub (main)
    participant J as Jenkins EC2 (18.143.139.31)
    participant ECR as AWS ECR (Private)
    participant K8S as K8s Cluster (Private :6443)

    Dev->>GH: git push origin main
    GH->>J: Webhook POST /github-webhook/ (200 OK)
    J->>J: Stages 1–5: Checkout, Venv, Compile, Unit & Integration Tests
    J->>J: Stages 6–7: Build Multi-Stage Docker Images & Tag (build-sha)
    J->>ECR: Stages 8–9: IAM Auth & Push Backend + Frontend
    J->>K8S: Stage 10: kubectl apply + set image (Scoped RBAC)
    K8S->>ECR: kubelet ecr-credential-provider pulls images (IAM Role)
    J->>K8S: Stage 11–12: Rollout Verification + /api/v1/health Check
    alt Health Check or Rollout Fails
        J->>K8S: Stage 13: kubectl rollout undo (Auto-Rollback)
    end
```

---

## 7. REST API Contract Summary

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/v1/auth/register` | Public | Register new `CITIZEN` account (`bcrypt` + JWT) |
| `POST` | `/api/v1/auth/login` | Public | Authenticate via JSON email/password → Bearer JWT |
| `POST` | `/api/v1/auth/token` | Public | OAuth2 password flow login for Swagger Authorize |
| `GET` | `/api/v1/auth/me` | Bearer JWT | Return current authenticated user profile |
| `POST` | `/api/v1/reports/image` | Public | Upload road photo → YOLO detect → `<20m` dedup → ticket |
| `POST` | `/api/v1/reports/video` | Public | Upload road video → async YOLO tracking → 1 ticket/class |
| `GET` | `/api/v1/tickets/` | Public | Paginated, filterable list of all road damage tickets |
| `GET` | `/api/v1/tickets/{id_or_code}` | Public | Lookup ticket by numeric ID or code (`RD-2026-XXXX`) |
| `GET` | `/api/v1/tickets/{id}/nearby-bundle` | Public | Corridor work-order bundle of nearby open tickets |
| `PATCH` | `/api/v1/tickets/{id}/status` | **OFFICIAL JWT** | Update ticket status + optional AI proof-of-repair |
| `POST` | `/api/v1/tickets/{id}/resolve` | Public / Official | Dedicated AI proof-of-repair image verification |
| `GET` | `/api/v1/analytics/summary` | Public | Citywide ticket totals, severity, status & damage breakdown |
| `GET` | `/api/v1/health` | Public | Backend readiness, Neon DB status, and ML API health |
| `GET` | `/metrics` | **Internal Only** | Prometheus HTTP latency, status codes & request counts |

---

## 8. Production Cloud Deployment Diagram & Infrastructure Design

```mermaid
flowchart TB
    subgraph Clients["Client Tier"]
        Browser["Web Browser\n(Citizens & Officials)"]
        DevCLI["Developer Git / Admin SSH"]
    end

    subgraph Edge["AWS Edge Tier"]
        CF["AWS CloudFront (E12AXPU2NHAJZ)\nhttps://d7wo3mfkaafg6.cloudfront.net\nTLS Termination (HTTP → HTTPS)"]
    end

    subgraph AWS["AWS Cloud — Region ap-southeast-1 (VPC 172.31.0.0/16)"]
        ECR["AWS ECR Private Registry\nroadwatch-backend & roadwatch-frontend"]

        subgraph JNode["EC2 #1: roadwatch-jenkins (t3.small)"]
            Jenkins["Jenkins LTS (:8080) | Docker Engine\nkubectl | Helm | Node Exporter (:9100)"]
        end

        subgraph K8S["Self-Managed Kubernetes v1.31 (kubeadm + containerd + Calico VXLAN)"]
            subgraph CPNode["EC2 #2: roadwatch-k8s-cp (m7i-flex.large, 8 GB RAM)"]
                CPComp["kube-apiserver (:6443 Private)\netcd | CoreDNS | Metrics Server"]
                MonComp["Namespace: monitoring\nPrometheus (5Gi PVC) | Grafana (2Gi PVC)\nAlertmanager (1Gi PVC) | kube-state-metrics"]
                Headlamp["Namespace: kubernetes-dashboard\nHeadlamp Web UI (/k8s/)"]
            end

            subgraph W1Node["EC2 #3: roadwatch-k8s-worker-1 (c7i-flex.large, 4 GB RAM)"]
                W1Comp["Ingress-NGINX (:80)\nroadwatch-backend (x2 + HPA)\nroadwatch-frontend (x1 + HPA)\nNode Exporter + ECR Provider"]
            end

            subgraph W2Node["EC2 #4: roadwatch-k8s-worker-2 (c7i-flex.large, 4 GB RAM)"]
                W2Comp["Ingress-NGINX (:80)\nroadwatch-frontend (x1 + HPA)\nNode Exporter + ECR Provider"]
            end
        end
    end

    subgraph External["External Managed Services"]
        Neon["Neon PostgreSQL\nap-southeast-1 (SSL Pooler)"]
        YOLO["External YOLO ML Service\nhttps://d27aph0gu4g2ie.cloudfront.net"]
    end

    Browser -- "HTTPS :443" --> CF
    CF -- "HTTP :80" --> W1Comp
    W1Comp <-- "Calico VXLAN" --> W2Comp
    DevCLI -- "git push / SSH" --> Jenkins
    Jenkins -- "IAM Push" --> ECR
    Jenkins -- "Private :6443" --> CPComp
    ECR -- "IAM Pull" --> W1Comp
    ECR -- "IAM Pull" --> W2Comp
    W1Comp -- "asyncpg SSL" --> Neon
    W1Comp -- "HTTPS /detect & /jobs" --> YOLO
    MonComp -- "Private VPC Scrape" --> Jenkins
```

### 8.1 Network Security & IAM Summary
- **Private Kubernetes API (`:6443`):** Restricted exclusively to `roadwatch-jenkins-sg` and the administrator IP; completely unreachable from the public internet.
- **Zero Static AWS Credentials:** `roadwatch-jenkins-role` (scoped ECR push) and `roadwatch-k8s-role` (scoped ECR read-only) authenticate automatically via EC2 IAM Instance Profiles.
- **Cluster Internal Security:** Calico `NetworkPolicy` isolates `roadwatch-backend` and `roadwatch-frontend`; `jenkins-deployer` ServiceAccount is restricted strictly to the `roadwatch` namespace.

### 8.2 Live Deployed Architecture Reference Snapshots

![Jenkins CI/CD Pipeline](images/06-jenkins-cicd-pipeline.png)
*Figure 1: Automated Jenkins CI/CD Pipeline (`roadwatch-cicd`) executing webhook-triggered builds and deployments.*

![Headlamp Kubernetes Cluster Overview](images/07-kubernetes-headlamp-dashboard.png)
*Figure 2: Live 3-node self-managed Kubernetes cluster (`Headlamp` at `/k8s/`) showing 3/3 Nodes Ready and 37/37 Pods Running.*

![Grafana Node Exporter Monitoring](images/08-grafana-monitoring-dashboard.jpg)
*Figure 3: Live Grafana monitoring dashboard (`/grafana`) displaying real-time EC2 CPU, load average, and memory metrics.*
