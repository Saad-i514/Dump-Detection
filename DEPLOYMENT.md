# RoadWatch — AWS Two-EC2 Docker & Jenkins CI/CD Deployment Guide

This document describes the production AWS infrastructure, Terraform IaC configuration, Docker containerization, Jenkins CI/CD automation, rollback workflow, and troubleshooting procedures for the integrated **RoadWatch** platform (`backend/` + `frontend/` + `nginx/`).

---

## 1. AWS Architecture

```mermaid
flowchart LR
    Dev["Developer (git push main)"] --> GH["GitHub Repo\nSaad-i514/Dump-Detection"]
    GH -- "Push Webhook\n(port 8080)" --> J["EC2 #1: roadwatch-jenkins\n(t3.small, Ubuntu 24.04)\nJenkins + Docker + AWS CLI"]
    J -- "IAM Role Push\n(roadwatch-jenkins-role)" --> ECR["AWS ECR\nroadwatch-backend\nroadwatch-frontend"]
    J -- "SSH over Private VPC\n(SG-to-SG port 22)" --> APP["EC2 #2: roadwatch-app\n(t3.small, Ubuntu 24.04)\nDocker Compose + Nginx"]
    ECR -- "IAM Read-Only Pull\n(roadwatch-app-role)" --> APP
    Users["Public Users"] -- "HTTP :80" --> APP
    APP -- "Async Video Jobs\n/detect & /detect/video/jobs" --> ML["External ML Service\nd27aph0gu4g2ie.cloudfront.net"]
```

---

## 2. AWS Resources Inventory (`ap-southeast-1`, Account `387030538614`)

All new CI/CD and application infrastructure is managed via **Terraform** in [`infra/aws-cicd/`](infra/aws-cicd/main.tf) (isolated from the existing ML server Terraform stack in `infra/`).

| Component | Name / ID | Configuration / Purpose |
| --- | --- | --- |
| **VPC / Subnet** | `vpc-0a50391056291766e` / `subnet-05e0f71e05082c9ec` | Existing default VPC (`ap-southeast-1a`) |
| **EC2 #1 (Jenkins CI/CD)** | `roadwatch-jenkins` (`i-0b4e314bdd29d574f`) | `t3.small`, 30 GB `gp3`, 2 GB swap, Public IP `18.143.139.31`, Private IP `172.31.32.27`. Runs Jenkins LTS, Java 21, Docker Engine, Git, AWS CLI v2. |
| **EC2 #2 (Application)** | `roadwatch-app` (`i-0d9678b73a6b3bba1`) | `t3.small`, 20 GB `gp3`, Public IP `13.229.82.40`, Private IP `172.31.40.157`. Runs Docker Engine, Compose plugin, AWS CLI v2, and application containers (**no Jenkins installed**). |
| **ECR Repositories** | `roadwatch-backend`, `roadwatch-frontend` | `scanOnPush=true`, lifecycle policy keeps last 10 images |
| **IAM Role (Jenkins)** | `roadwatch-jenkins-role` / `roadwatch-jenkins-profile` | Scoped ECR push/pull on `arn:aws:ecr:ap-southeast-1:387030538614:repository/roadwatch-*` |
| **IAM Role (App)** | `roadwatch-app-role` / `roadwatch-app-profile` | Scoped ECR read-only pull on `arn:aws:ecr:ap-southeast-1:387030538614:repository/roadwatch-*` |
| **Security Group (Jenkins)** | `roadwatch-jenkins-sg` (`sg-0a38baa0107ef6ff1`) | TCP `22` restricted to admin IP; TCP `8080` restricted to admin IP + official GitHub webhook CIDRs |
| **Security Group (App)** | `roadwatch-app-sg` (`sg-03880c075c5cd3faa`) | TCP `22` restricted to `roadwatch-jenkins-sg` + admin IP; TCP `80` & `443` open to `0.0.0.0/0` |
| **EC2 Key Pair** | `roadwatch-deploy-key` | Ed25519 key stored locally at `~/.ssh/roadwatch-deploy-key.pem` (never committed to Git) |
| **GitHub Webhook** | Hook ID `721168298` | `push` event → `http://18.143.139.31:8080/github-webhook/` |

> Existing EC2 instances (`dump-detection` ML server `i-060780cf7ac3abb2c` and `vos-api` `i-01b444ddbbfd0294a`) were left untouched.

---

## 3. Application & Jenkins Endpoints

- **Live Application (Frontend)**: `http://13.229.82.40/`
- **Live Backend Swagger Docs**: `http://13.229.82.40/docs`
- **Live Backend Health Check**: `http://13.229.82.40/api/v1/health`
- **Jenkins Dashboard (restricted to admin IP)**: `http://18.143.139.31:8080`
  - Username: `admin`
  - Password: stored on the Jenkins EC2 at `/root/jenkins-admin-pass` (`sudo cat /root/jenkins-admin-pass`)

---

## 4. Docker Architecture & Runtime Environment

- **`backend/Dockerfile`**: Multi-stage `python:3.11-slim` build, non-root `appuser`, health check on `GET /api/v1/health`, `.dockerignore` excludes `.env`, tests, and local SQLite files.
- **`frontend/Dockerfile`**: Multi-stage `node:20-alpine` build using Next.js `output: "standalone"`, `NEXT_PUBLIC_API_BASE_URL=/` (same-origin via Nginx), non-root `nextjs` user.
- **`nginx/default.conf`**:
  - `client_max_body_size 60M` and `proxy_read_timeout 300s` to support 50 MiB video uploads and long-running async ML video jobs.
  - Routes `/api/*`, `/docs`, `/redoc`, `/openapi.json`, `/uploads/*` → `backend:8000`, and `/` → `frontend:3000`.
- **`docker-compose.yml`**: Runs `backend`, `frontend`, and `nginx` with `restart: unless-stopped` (auto-restarts on reboot) and named volumes (`backend_uploads`, `backend_data`).

### Switching to Your Neon PostgreSQL `DATABASE_URL`
Runtime secrets live only in `/opt/roadwatch/.env` on `roadwatch-app` (never baked into Docker images):

```bash
ssh -i ~/.ssh/roadwatch-deploy-key.pem ubuntu@13.229.82.40
nano /opt/roadwatch/.env
# Update DATABASE_URL=postgresql+asyncpg://user:pass@ep-xxx.aws.neon.tech/neondb?ssl=require
cd /opt/roadwatch
docker compose --env-file .env --env-file .env.images up -d backend
curl -s http://127.0.0.1/api/v1/health
```

---

## 5. Jenkins CI/CD Pipeline (`Jenkinsfile`)

Every push to `main` triggers the `roadwatch-cicd` pipeline via GitHub webhook through all 11 stages:

1. **Checkout Source Code** — computes `IMAGE_TAG = "${BUILD_NUMBER}-${GIT_COMMIT_SHORT}"`
2. **Install Dependencies** — creates Python venv and installs `backend/requirements.txt`
3. **Run Tests** — executes `backend/test_auth.py` and `backend/test_video_async.py`
4. **Build Docker Image** — builds `roadwatch-backend` and `roadwatch-frontend`
5. **Tag Docker Image** — tags with `${IMAGE_TAG}` and `latest`
6. **Authenticate with AWS ECR** — uses EC2 IAM instance profile (no static AWS keys)
7. **Push Docker Image to ECR** — pushes both repositories to AWS ECR
8. **Connect to Application EC2** — uses Jenkins SSH credential `app-ec2-ssh-key` and private IP `app-ec2-host` to sync `docker-compose.yml`, `nginx/default.conf`, and `deploy-remote.sh`
9. **Deploy the New Docker Image** — runs `/opt/roadwatch/deploy-remote.sh` on App EC2 (pulls from ECR via read-only IAM role and replaces containers)
10. **Health Check** — verifies `/nginx-health`, `/api/v1/health`, and `/`
11. **Deployment Verification** — prints active `.current_tag` and running `docker compose ps`

---

## 6. Rollback Procedure

### Automatic Rollback
`/opt/roadwatch/deploy-remote.sh` records the last healthy tag in `/opt/roadwatch/.current_tag`. If a new deployment fails health checks within 90s, the script automatically restores `.previous_tag`, restarts the previous containers, verifies health, and fails the Jenkins build.

### Manual Rollback
```bash
ssh -i ~/.ssh/roadwatch-deploy-key.pem ubuntu@13.229.82.40
cd /opt/roadwatch
cat .previous_tag
/opt/roadwatch/deploy-remote.sh ap-southeast-1 387030538614.dkr.ecr.ap-southeast-1.amazonaws.com "$(cat .previous_tag)"
```

---

## 7. Troubleshooting & Terraform Management

```bash
# Inspect live containers and logs on Application EC2
ssh -i ~/.ssh/roadwatch-deploy-key.pem ubuntu@13.229.82.40
cd /opt/roadwatch
docker compose --env-file .env --env-file .env.images ps
docker compose --env-file .env --env-file .env.images logs -f --tail=100 backend

# Inspect Jenkins service logs on Jenkins EC2
ssh -i ~/.ssh/roadwatch-deploy-key.pem ubuntu@18.143.139.31
sudo journalctl -u jenkins -n 100 --no-pager

# Manage or tear down AWS infrastructure with Terraform
cd infra/aws-cicd
terraform plan
# terraform destroy   # Tears down only the RoadWatch CI/CD & App resources
```
