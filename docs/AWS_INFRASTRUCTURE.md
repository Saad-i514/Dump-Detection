# AWS Infrastructure & Terraform Guide

## 1. Account & Region
- **AWS Account ID**: `387030538614`
- **Region**: `ap-southeast-1` (Asia Pacific – Singapore)
- **VPC**: Default VPC `vpc-0a50391056291766e` (`172.31.0.0/16`)
- **Subnet**: `subnet-05e0f71e05082c9ec` (`ap-southeast-1a`)
- **Key Pair**: `roadwatch-deploy-key` (Ed25519, stored locally at `~/.ssh/roadwatch-deploy-key.pem`)

## 2. EC2 Instances

| Instance | ID | Type | Storage | Public IP | Private IP | Purpose |
| --- | --- | --- | --- | --- | --- | --- |
| `roadwatch-jenkins` | `i-0b4e314bdd29d574f` | `t3.small` | 30 GB `gp3` + 2 GB swap | `18.143.139.31` | `172.31.32.27` | Jenkins LTS, Docker Engine, `kubectl`, Helm, AWS CLI, Node Exporter (`:9100`), Jenkins `/prometheus` |
| `roadwatch-k8s-cp` | `i-0b4c7d5412a589a27` | `m7i-flex.large` (2 vCPU / 8 GB RAM) | 40 GB `gp3` | `13.229.211.141` | `172.31.46.37` | Self-managed Kubernetes v1.31 Control Plane (`containerd`, `kubeadm`, tainted `NoSchedule`), Calico VXLAN CNI, Metrics Server, Prometheus + Grafana + Alertmanager (`monitoring`), Headlamp (`/k8s`) |
| `roadwatch-k8s-worker-1` | `i-00fccd03a1f8d0cae` | `c7i-flex.large` (2 vCPU / 4 GB RAM) | 30 GB `gp3` | `47.129.229.182` | `172.31.39.47` | Kubernetes Worker 1 (`containerd`, `kubelet`, `ecr-credential-provider`, Ingress-NGINX, `roadwatch-backend` ×2, `roadwatch-frontend` ×1, CloudFront origin) |
| `roadwatch-k8s-worker-2` | `i-0263a4e0feab98444` | `c7i-flex.large` (2 vCPU / 4 GB RAM) | 30 GB `gp3` | `56.10.189.211` | `172.31.32.151` | Kubernetes Worker 2 (`containerd`, `kubelet`, `ecr-credential-provider`, Ingress-NGINX, `roadwatch-frontend` ×1) |
| `roadwatch-app` *(legacy Docker Compose)* | `i-0d9678b73a6b3bba1` | `t3.small` | 20 GB `gp3` | `13.229.82.40` | `172.31.40.157` | Preserved untouched from initial 2-EC2 Docker Compose deployment |
| `dump-detection` *(external ML)* | `i-060780cf7ac3abb2c` | `t3.small` | — | `47.129.70.209` | `172.31.29.187` | External YOLO ML inference service behind `https://d27aph0gu4g2ie.cloudfront.net` (untouched) |

## 3. AWS CloudFront (HTTPS Edge) & AWS ECR
- **CloudFront Distribution**: `E12AXPU2NHAJZ` (`https://d7wo3mfkaafg6.cloudfront.net`)
  - Origin: `ec2-47-129-229-182.ap-southeast-1.compute.amazonaws.com` (HTTP port `80`, 60s read timeout)
  - Policy: `redirect-to-https`, AWS Managed `CachingDisabled` + `AllViewer` (forwards `Authorization` Bearer JWTs, cookies, and query strings)
  - Serves: `/` (RoadWatch Frontend), `/api/*` & `/docs` (FastAPI Backend), `/grafana` (Grafana), `/k8s/` (Headlamp Kubernetes Dashboard)
- **ECR Repositories** (managed in `infra/aws-cicd/`):
  - `387030538614.dkr.ecr.ap-southeast-1.amazonaws.com/roadwatch-backend` (`scanOnPush=true`, keeps last 10 images)
  - `387030538614.dkr.ecr.ap-southeast-1.amazonaws.com/roadwatch-frontend` (`scanOnPush=true`, keeps last 10 images)

## 4. IAM Roles (Instance Profiles — Zero Static Keys)
- **`roadwatch-jenkins-role` (`roadwatch-jenkins-profile`)**: Scoped ECR push/pull strictly on `arn:aws:ecr:ap-southeast-1:387030538614:repository/roadwatch-*`.
- **`roadwatch-k8s-role` (`roadwatch-k8s-profile`)**: Scoped ECR read-only pull (`GetAuthorizationToken`, `BatchCheckLayerAvailability`, `GetDownloadUrlForLayer`, `BatchGetImage`, `DescribeImages`) on `roadwatch-*`, consumed by `kubelet`'s `ecr-credential-provider` (6h auto-refresh).

## 5. Security Groups
- **`roadwatch-jenkins-sg` (`sg-0a38baa0107ef6ff1`)**:
  - `22` (SSH): Admin IP only (`154.192.12.59/32`)
  - `8080` (Jenkins): Admin IP + official GitHub webhook CIDRs + `roadwatch-k8s-sg` (for `/prometheus` scrape)
  - `9100` (Node Exporter): `roadwatch-k8s-sg` only (private VPC)
- **`roadwatch-k8s-sg` (`sg-08abfd858be618663`)**:
  - `22` (SSH): Admin IP + `roadwatch-jenkins-sg`
  - `6443` (Kubernetes API): `roadwatch-jenkins-sg` + Admin IP only (**never public**)
  - `80` & `443` (Ingress-NGINX): `0.0.0.0/0`
  - All intra-cluster traffic: self-referencing SG (`self = true`) across Control Plane, Worker 1, and Worker 2

## 6. Terraform Management (4-Instance Cluster Active)
All Kubernetes + CloudFront AWS infrastructure lives in [`infra/aws-k8s/`](../infra/aws-k8s/main.tf) with `worker_count = 2` active by default.

```bash
cd infra/aws-k8s
terraform plan
# Scale further if desired (e.g., 3 workers):
# terraform apply -var="worker_count=3"
```

## 7. Phase 11 Production Readiness Roadmap
> **Important:** A single control-plane node (`roadwatch-k8s-cp`) is a **control-plane single point of failure (SPOF)** and does **not** provide full Kubernetes control-plane HA.

For full production HA:
1. **3 Control-Plane Nodes** across 3 AZs (`ap-southeast-1a/1b/1c`) with stacked or external etcd behind an **AWS Network Load Balancer (NLB)** on port `6443`.
2. **Custom Domain + Managed TLS** via Route 53 + ACM on CloudFront / ALB (or `cert-manager` + Let's Encrypt).
3. **Multi-AZ Persistent Storage** via AWS EBS CSI Driver / EFS CSI Driver (replacing single-node `local-path`) and **external Neon/RDS PostgreSQL**.
4. **Automated etcd Snapshots** (`etcdctl snapshot save`) uploaded to versioned S3 buckets on a cron schedule.
5. **Centralized Log Aggregation** (Loki + Promtail or Fluent Bit → CloudWatch/OpenSearch).
