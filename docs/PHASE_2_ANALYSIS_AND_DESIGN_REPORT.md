# PHASE 2: Analysis and Design Report

| Field | Details |
| --- | --- |
| **Institution** | Military College of Signals (MCS), NUST — Rawalpindi |
| **Course** | Software Construction (BESE-30ABC, Fall 2026) |
| **Instructor** | Snr. Lec. Fawad Khan |
| **Targeted CLO** | CLO 2 — Bloom's Taxonomy Level: C3 (Apply) [10 Marks] |
| **Project Title** | **RoadWatch** — AI-Assisted Road Damage Detection, GIS Prioritization & Cloud DevOps Platform |
| **Repository** | `https://github.com/Saad-i514/Dump-Detection` |
| **Live HTTPS System** | `https://d7wo3mfkaafg6.cloudfront.net/` |

---

## 1. Objective

The objective of Phase 2 is to transform the **RoadWatch** problem statement and its five core functional requirements into a rigorous, industry-standard software design using UML notations — covering technology selection and rationale, Use Case modeling, Class Diagrams, Sequence Diagrams, and a production AWS/Kubernetes Deployment Diagram.

---

## 2. Tools, Technologies, and Frameworks

Every tool in the RoadWatch stack was selected deliberately based on engineering trade-offs (performance, scalability, security, and cloud cost).

| Category | Chosen Tool / Framework | Purpose in RoadWatch | Why Chosen Over Alternatives |
| --- | --- | --- | --- |
| **IDE & Version Control** | VS Code, Git, GitHub (`Saad-i514/Dump-Detection`) | Source editing, branch integration (`Haxxan` backend + `Tooba` frontend → `main`), webhook CI/CD triggers | Industry-standard workflow with native GitHub push webhooks and multi-language tooling |
| **Frontend Framework** | **Next.js 16.4.6** (React 19, TypeScript, Tailwind CSS v4) | Citizen Reporting Portal, Authority GIS Dashboard, Login/Register, Ticket Tracker | App Router, `output: "standalone"` small Docker footprint, strong TypeScript type safety vs. plain React SPA |
| **GIS & Visualization** | **Leaflet** (`react-leaflet`) & **Recharts** | Interactive map pin-drop for GPS coordinates, citywide defect map, severity/status analytics charts | Open-source with OpenStreetMap tiles (zero Google Maps API billing) |
| **Backend Framework** | **FastAPI** (Python 3.11+, Uvicorn, Pydantic v2) | Async REST API (`/api/v1/*`), OpenAPI/Swagger docs (`/docs`), multipart image/video uploads, `/metrics` | Native `async/await` for non-blocking ML HTTP calls, automatic Pydantic validation & OpenAPI docs vs. synchronous Flask/Django |
| **Database & ORM** | **Neon PostgreSQL** (`ap-southeast-1`) + **SQLAlchemy 2.0 Async** (`asyncpg` / `aiosqlite`) | Persists `users`, `damage_tickets`, and `ticket_reports` across multiple backend replicas | Concurrent multi-pod writes with SSL pooling in same region as AWS cluster; avoids SQLite single-writer lock & RDS fixed cost |
| **Authentication & Security** | **PyJWT** (HS256) + **bcrypt** + OAuth2 Bearer | Stateless JWT authentication, salted password hashing, Role-Based Access Control (`CITIZEN` vs. `OFFICIAL`) | Industry-standard cryptographic hashing and stateless horizontal scaling across Kubernetes replicas |
| **Computer Vision / AI** | **Ultralytics YOLO (PyTorch)** external ML service (`d27aph0gu4g2ie.cloudfront.net`) | Detects `D00` Longitudinal Crack, `D10` Transverse Crack, `D20` Alligator Crack, `D40` Pothole; async video tracking | Decouples heavy ML inference from the web backend; async `/detect/video/jobs` prevents gateway timeouts |
| **Containerization** | **Docker** (Multi-stage builds) + **`containerd`** (K8s runtime) | Packages backend & frontend into minimal non-root images (UID `10001`) | Multi-stage builds cut image size dramatically; `containerd` is the official lightweight Kubernetes CRI runtime |
| **Orchestration & IaC** | **Self-Managed Kubernetes (`kubeadm` v1.31)** + **Terraform** + **Calico VXLAN** + **Ingress-NGINX** | 3-node cluster (Control Plane + 2 Workers), HPA (2–5 replicas), NetworkPolicies, RBAC, automated IaC | Full control and zero EKS control-plane fee (~\$73/mo saved); Terraform ensures reproducible, zero-drift AWS provisioning |
| **CI/CD & Registry** | **Jenkins LTS** (Dedicated EC2) + **AWS ECR** (Private) | 13-stage automated test → build → push → K8s rollout → health check → auto-rollback pipeline | Private VPC access to K8s API `:6443` without exposing `:6443` publicly; IAM instance profiles eliminate static AWS keys |
| **Edge & Monitoring** | **AWS CloudFront** + **Prometheus** + **Grafana** + **Alertmanager** + **Headlamp** | HTTPS TLS termination, 27 Grafana dashboards, 9 alert rules, Kubernetes web UI (`/k8s/`) | Free-tier HTTPS without buying a domain; CNCF-standard observability with persistent PVCs |

---

## 3. Main Use Case Diagram & 5 Core Use Cases

### 3.1 Main Use Case Diagram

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

### 3.2 Detailed Use Case Specifications

#### UC-1: Citizen & Official Authentication and Role-Based Access Control (RBAC)
- **Primary Actors:** Citizen, Municipal Official
- **Preconditions:** User accesses `https://d7wo3mfkaafg6.cloudfront.net/login` or `/register`.
- **Main Flow:**
  1. Citizen registers via `POST /api/v1/auth/register` with full name, email, and password (role is enforced as `CITIZEN`; self-registering as `OFFICIAL` is blocked with `HTTP 403`).
  2. Password is salted and hashed via `bcrypt`; user record is stored in Neon PostgreSQL.
  3. User signs in via `POST /api/v1/auth/login` (or OAuth2 `/api/v1/auth/token`) and receives an HS256 JWT Bearer token.
  4. Frontend attaches `Authorization: Bearer <token>` to subsequent requests; `GET /api/v1/auth/me` validates the session.
- **Postconditions:** Authenticated user accesses authorized routes (`OFFICIAL` unlocks Authority Command Dashboard & status updates).

#### UC-2: AI Road Damage Image Reporting & Geospatial Deduplication
- **Primary Actor:** Citizen Reporter | **Secondary Actor:** External YOLO ML Service
- **Preconditions:** Citizen selects a road image (JPEG/PNG/WebP, max 10 MB) and pins GPS coordinates on the Leaflet map.
- **Main Flow:**
  1. Frontend submits multipart form data to `POST /api/v1/reports/image`.
  2. Backend validates file format/size, persists media to `/app/uploads`, and calls `MLClient.detect_image()` (`POST /detect`) with exponential backoff retries on `429`/`503`.
  3. If 0 defects are found, backend returns `damage_detected: false`.
  4. If defects are detected, `TicketService` computes Haversine distance against open tickets of the same primary class within **20 meters**.
  5. If a duplicate exists, `report_count` increments, the new `TicketReport` attaches, and priority score recalculates; otherwise, a new `DamageTicket` (`RD-2026-XXXX`) is created.
- **Postconditions:** Deduplicated ticket with severity score, bounding boxes, and priority level is saved and returned.

#### UC-3: Automated Multi-Frame Video Inspection & Class-Grouped Ticket Generation
- **Primary Actor:** Citizen / Survey Operator | **Secondary Actor:** External YOLO ML Service
- **Preconditions:** User uploads a road video (MP4/MOV/AVI/MKV, max 50 MB), sets `frame_stride` (default `2`), and pins corridor GPS coordinates.
- **Main Flow:**
  1. Frontend submits video to `POST /api/v1/reports/video`.
  2. `MLClient.detect_video()` forwards the clip to the ML service; on `HTTP 409` (async-only ML server), it automatically submits to `POST /detect/video/jobs` (`202 Accepted`) and polls `GET /detect/video/jobs/{job_id}` until `status == "completed"`.
  3. Backend groups all tracked detections by damage class (`D00`, `D10`, `D20`, `D40`) so one video creates/updates **at most 1 ticket per unique damage class** (zero duplicate rows).
  4. Backend persists/updates tickets in Neon PostgreSQL and returns frame stats, duplication ratio, severity breakdown, and unique ticket list.
- **Postconditions:** Video inspection summary and clean class-grouped tickets are displayed in the UI.

#### UC-4: Citizen Live Ticket Tracking & Authority GIS Dashboard / Corridor Bundling
- **Primary Actors:** Citizen, Municipal Official
- **Main Flow:**
  1. Citizens enter a ticket code (e.g., `RD-2026-0002`) in **Track My Report** (`GET /api/v1/tickets/{code}`) to view live status, priority score, and inspection imagery.
  2. Municipal Officials open the **Authority Dashboard** to inspect the interactive Leaflet City Defect Map, Recharts severity/status/damage-type analytics (`/api/v1/analytics/*`), and sorted repair priority queue.
  3. Officials query `GET /api/v1/tickets/{id}/nearby-bundle` to group nearby open tickets along the same corridor into a single efficient work order.
- **Postconditions:** Maintenance crews dispatch based on data-driven priority scores and geographic bundles.

#### UC-5: AI Proof-of-Repair Verification & Automated Cloud CI/CD Observability
- **Primary Actors:** Municipal Official, DevOps Engineer
- **Main Flow:**
  1. After road repair, an Official submits a post-repair photo via `PATCH /api/v1/tickets/{id}/status` (RBAC-protected, `OFFICIAL` only) or `POST /api/v1/tickets/{id}/resolve`.
  2. Backend sends the after-repair photo to YOLO ML: if `0` defects remain, ticket transitions to `RESOLVED`; if defects persist, it is flagged `NEEDS_REVIEW`.
  3. Simultaneously, DevOps engineers monitor live cluster/app/Jenkins health via Grafana (`https://d7wo3mfkaafg6.cloudfront.net/grafana`), Headlamp (`/k8s/`), and Jenkins (`18.143.139.31:8080`), with automatic rollback on failed deployments.
- **Postconditions:** Repair quality is verified by AI, and infrastructure health is continuously monitored with alerting.

---

## 4. UML Class Diagram

The class diagram below models the actual SQLAlchemy ORM entities, service layer classes, and ML integration components implemented in `backend/app/`.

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

## 5. UML Sequence Diagrams

### 5.1 Sequence Diagram 1 — Image Damage Report & Geospatial Deduplication

```mermaid
sequenceDiagram
    actor Citizen
    participant UI as Next.js Frontend
    participant API as FastAPI Backend (/reports/image)
    participant SVC as TicketService
    participant ML as External YOLO ML API
    participant DB as Neon PostgreSQL

    Citizen->>UI: Upload road photo + pin GPS + submit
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

### 5.2 Sequence Diagram 2 — Async Multi-Frame Video Inspection & Class Grouping

```mermaid
sequenceDiagram
    actor User as Citizen / Surveyor
    participant UI as Next.js Video Form
    participant API as FastAPI Backend (/reports/video)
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

### 5.3 Sequence Diagram 3 — JWT Authentication & RBAC Proof-of-Repair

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

### 5.4 Sequence Diagram 4 — 13-Stage Automated Jenkins CI/CD & Rollback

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

## 6. Deployment Diagram

The deployment diagram below depicts the exact live AWS 4-EC2 + CloudFront + Kubernetes + Neon PostgreSQL infrastructure provisioned with Terraform.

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

### Live Infrastructure Verification Snapshots
- **Jenkins CI/CD Pipeline (`roadwatch-cicd`):**
  ![Jenkins CI/CD Pipeline](images/06-jenkins-cicd-pipeline.png)
- **Self-Managed 3-Node Kubernetes Cluster (Headlamp UI):**
  ![Headlamp Kubernetes Cluster Overview](images/07-kubernetes-headlamp-dashboard.png)
- **Prometheus & Grafana Live Node Telemetry:**
  ![Grafana Node Exporter Monitoring](images/08-grafana-monitoring-dashboard.jpg)
