# Jenkins CI/CD Pipeline Guide

## 1. Jenkins Server (`roadwatch-jenkins`, `18.143.139.31`)
- **URL**: `http://18.143.139.31:8080` (restricted to admin IP + GitHub webhook CIDRs)
- **Tools installed**: Jenkins LTS, Java 21, Docker Engine, Git, AWS CLI v2, `kubectl`, Helm v3, Prometheus `node_exporter` (`:9100`)
- **Plugins installed**: `workflow-aggregator`, `git`, `github`, `ssh-agent`, `credentials-binding`, `plain-credentials`, `ssh-credentials`, `timestamper`, `configuration-as-code`, `prometheus`
- **GitHub Webhook**: `push` event on `Saad-i514/Dump-Detection` → `http://18.143.139.31:8080/github-webhook/`

## 2. Jenkins Credentials (Encrypted Credentials Store)
- `k8s-jenkins-kubeconfig` (Secret File): Least-privilege `jenkins-deployer` ServiceAccount kubeconfig targeting `https://172.31.46.37:6443` over private VPC (scoped strictly to `roadwatch` namespace).
- `k8s-app-url` (Secret Text): `http://172.31.39.47` (Worker 1 private VPC Ingress endpoint for Stage 12 health checks).

## 3. Pipeline Stages (`Jenkinsfile`)
1. **GitHub Checkout** — checks out `main`, computes `IMAGE_TAG = "${BUILD_NUMBER}-${GIT_COMMIT_SHORT}"`
2. **Dependency Installation** — creates `.ci-venv` and installs `backend/requirements.txt`
3. **Code Quality Checks** — compiles & validates all Python modules (`compileall`)
4. **Unit Testing** — runs `backend/test_video_async.py` (async ML job polling + 1-ticket-per-class grouping)
5. **Integration Testing** — runs `backend/test_auth.py` (8-suite FastAPI ASGI + SQLite + JWT + RBAC suite); failures halt the pipeline
6. **Docker Build** — builds `roadwatch-backend` and `roadwatch-frontend` (`NEXT_PUBLIC_API_BASE_URL=/`)
7. **Docker Image Tagging** — tags both images with `${IMAGE_TAG}` and `latest`
8. **AWS ECR Authentication** — uses EC2 IAM instance profile (`roadwatch-jenkins-role`)
9. **Push Docker Image to ECR** — pushes immutable `${IMAGE_TAG}` and `latest` to ECR
10. **Kubernetes Deployment** — applies `k8s/` manifests and updates deployment images with change-cause annotation
11. **Rollout Verification** — waits for zero-downtime `kubectl rollout status` on both deployments
12. **Application Health Check** — verifies `GET /api/v1/health` (`"healthy"`) and `GET /` (`HTTP 200`)
13. **Automatic Rollback on Failure** — `post { failure }` automatically executes `kubectl rollout undo` for both deployments if rollout or health checks fail
