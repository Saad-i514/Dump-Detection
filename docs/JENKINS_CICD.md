# Jenkins CI/CD Automation & Pipeline Engineering Report

> **Jenkins EC2:** `roadwatch-jenkins` (`i-0b4e314bdd29d574f`, `t3.small`, `18.143.139.31` / `172.31.32.27`)  
> **Dashboard URL:** `http://18.143.139.31:8080` *(restricted to Admin IP + GitHub Webhook CIDRs)*  
> **Pipeline Job:** `roadwatch-cicd` (Declarative Pipeline from [`Jenkinsfile`](../Jenkinsfile))  
> **GitHub Webhook:** Hook ID `721168298` (`push` events on `Saad-i514/Dump-Detection` → `/github-webhook/`)

---

## 1. Automated Provisioning (Zero Manual Dashboard Setup)

Jenkins was installed and configured completely via automation ([`infra/aws-cicd/configure-jenkins.sh`](../infra/aws-cicd/configure-jenkins.sh) + Groovy Script Console API):
- **Runtime:** Ubuntu 24.04 LTS, OpenJDK 21 (`-Xmx768m` JVM cap + 2 GB swap for Docker builds), Docker Engine, Git, AWS CLI v2, `kubectl`, Helm v3.
- **Metrics Export:** Prometheus `node_exporter` (systemd service on `:9100`) and Jenkins `prometheus` plugin (`/prometheus` on `:8080`), scraped over the private VPC by Prometheus on the Kubernetes cluster.
- **Installed Plugins:** `workflow-aggregator`, `git`, `github`, `ssh-agent`, `credentials-binding`, `plain-credentials`, `ssh-credentials`, `timestamper`, `configuration-as-code`, `prometheus`.
- **Encrypted Jenkins Credentials Store:**
  - `k8s-jenkins-kubeconfig` *(Secret File)*: Least-privilege `jenkins-deployer` ServiceAccount kubeconfig targeting `https://172.31.46.37:6443` over the private VPC (scoped exclusively to the `roadwatch` namespace).
  - `k8s-app-url` *(Secret Text)*: `http://172.31.39.47` (Worker 1 private VPC Ingress endpoint used by Stage 12 health checks).

### Why Jenkins on a Dedicated EC2 (and Why Not Alternatives)?
| Decision | Why We Chose It | Why Not Alternatives? |
| --- | --- | --- |
| **Jenkins on Separate EC2** | Keeps heavy Docker/Next.js builds isolated from Kubernetes worker CPU/RAM; lives inside the private VPC so it can reach K8s API `:6443` without exposing `:6443` to the internet | **Running Jenkins inside App/K8s EC2** causes resource contention and mixes build privileges with runtime workloads; **GitHub Actions (cloud runners)** cannot reach a private-only K8s API `:6443` without opening it publicly or maintaining a self-hosted runner |
| **Declarative `Jenkinsfile` + Groovy Bootstrap** | Entire CI/CD pipeline is version-controlled in Git alongside the app and provisioned without manual clicking | **Manual Freestyle Jenkins Jobs** drift over time, cannot be code-reviewed in PRs, and are lost if the server is rebuilt |
| **Immutable `<build>-<sha>` Tags** | Ties every deployed container directly to its exact Jenkins build and Git commit for instant, deterministic rollbacks | **Using `:latest` only** makes it impossible to know which commit is running or roll back cleanly |
| **Scoped `jenkins-deployer` RBAC** | Limits blast radius strictly to the `roadwatch` namespace (cannot read Secrets or touch `kube-system`/`monitoring`) | **Using `admin.conf` (`cluster-admin`)** violates least privilege — a compromised build script could take over the entire cluster |

---

## 2. End-to-End CI/CD Flow

```mermaid
sequenceDiagram
    participant Dev as Developer
    participant GH as GitHub (main)
    participant J as Jenkins (EC2 #1)
    participant ECR as AWS ECR
    participant K8S as K8s Cluster (EC2 #2–#4)

    Dev->>GH: git push origin main
    GH->>J: HTTP POST /github-webhook/ (200 OK)
    J->>GH: Stage 1: Checkout commit
    J->>J: Stages 2–5: Venv, Compileall, Unit & Integration Tests
    Note over J: Pipeline aborts here if ANY test fails
    J->>J: Stages 6–7: Docker Build & Tag (build-sha + latest)
    J->>ECR: Stages 8–9: IAM Auth & Push Backend + Frontend
    J->>K8S: Stage 10: kubectl apply + set image (private :6443, RBAC)
    K8S->>ECR: kubelet ecr-credential-provider pulls new images
    J->>K8S: Stage 11: Wait for RollingUpdate rollout status
    J->>K8S: Stage 12: Verify /api/v1/health & / return HTTP 200
    alt Deployment or Health Check Fails
        J->>K8S: Stage 13: kubectl rollout undo (Automatic Rollback)
        J-->>Dev: Report FAILURE
    else All Checks Pass
        J-->>Dev: Report SUCCESS
    end
```

---

## 3. Detailed Breakdown of All 13 Pipeline Stages (`Jenkinsfile`)

| # | Stage Name | What It Executes | Failure Behavior |
| --- | --- | --- | --- |
| **1** | **GitHub Checkout** | Checks out `main`, captures short Git SHA (`git rev-parse --short HEAD`), and computes immutable `IMAGE_TAG = "${BUILD_NUMBER}-${GIT_COMMIT_SHORT}"`. | Stops build |
| **2** | **Dependency Installation** | Creates an isolated `.ci-venv` and installs `backend/requirements.txt`. | Stops build |
| **3** | **Code Quality Checks** | Runs `python -m compileall -q backend/app` to catch syntax or import defects early. | Stops build |
| **4** | **Unit Testing** | Runs `backend/test_video_async.py` verifying async `/detect/video/jobs` polling and 1-ticket-per-damage-class grouping. | Stops build (no image built) |
| **5** | **Integration Testing** | Runs `backend/test_auth.py` (8 full FastAPI ASGI suites covering DB init, registration, bcrypt, JWT login, OAuth2, RBAC, and OpenAPI). | Stops build (no image built) |
| **6** | **Docker Build** | Builds `roadwatch-backend:${IMAGE_TAG}` and `roadwatch-frontend:${IMAGE_TAG}` (`NEXT_PUBLIC_API_BASE_URL=/`). | Stops build |
| **7** | **Docker Image Tagging** | Tags both images with immutable `${IMAGE_TAG}` (for traceability & rollback) and `latest`. | Stops build |
| **8** | **AWS ECR Authentication** | Calls `aws ecr get-login-password --region ap-southeast-1` via `roadwatch-jenkins-role` IAM instance profile. | Stops build |
| **9** | **Push Docker Image to ECR** | Pushes both repositories (`${IMAGE_TAG}` and `latest`) to private AWS ECR. | Stops build |
| **10** | **Kubernetes Deployment** | Applies `k8s/` manifests (`configmap`, `service`, `ingress`, `hpa`, `network-policy`, `deployment`), updates container images to `${IMAGE_TAG}`, and records `kubernetes.io/change-cause`. | Triggers Stage 13 rollback |
| **11** | **Rollout Verification** | Runs `kubectl -n roadwatch rollout status` on both deployments (`--timeout=180s`) and prints pod placement. | Triggers Stage 13 rollback |
| **12** | **Application Health Check** | Polls `${K8S_APP_URL}/api/v1/health` (verifying `"healthy"`) and `${K8S_APP_URL}/` (`HTTP 200`) up to 6 times. | Triggers Stage 13 rollback |
| **13** | **Automatic Rollback** | Executed in `post { failure }` whenever `DEPLOY_STARTED == 'true'`: runs `kubectl rollout undo` on both deployments and waits for the previous healthy revision to stabilize. | Restores prior version & marks build `FAILURE` |

---

## 4. Security & Maintenance Notes
- **Concurrent Build Protection:** `disableConcurrentBuilds()` prevents overlapping rollouts from racing on the cluster.
- **Disk Hygiene:** `buildDiscarder(numToKeepStr: '15')` and `post { always { docker image prune -f } }` keep the 30 GB EBS volume clean automatically.
- **Admin Password:** Stored only on the Jenkins EC2 at `/root/jenkins-admin-pass` (`chmod 600`), never in Git.
