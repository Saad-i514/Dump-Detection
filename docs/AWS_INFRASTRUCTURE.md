# AWS Infrastructure & Terraform Architecture Report

> **AWS Account ID:** `387030538614`  
> **AWS Region:** `ap-southeast-1` (Asia Pacific – Singapore)  
> **VPC:** `vpc-0a50391056291766e` (`172.31.0.0/16`)  
> **Subnet:** `subnet-05e0f71e05082c9ec` (`ap-southeast-1a`, Public)  
> **Terraform Stacks:** [`infra/aws-k8s/`](../infra/aws-k8s/main.tf) (Kubernetes + CloudFront) and [`infra/aws-cicd/`](../infra/aws-cicd/main.tf) (Jenkins + ECR + Legacy App)

---

## 1. Architectural Design Rationale

Rather than placing CI/CD, container orchestration, and application workloads onto a single virtual machine, this infrastructure separates concerns across **four EC2 instances**:

1. **Isolation of Build vs. Runtime (`roadwatch-jenkins` vs. Kubernetes cluster):** Docker builds and Next.js compilations are CPU- and memory-intensive. Running Jenkins on its own EC2 instance ensures that heavy CI builds never starve live user traffic or destabilize Kubernetes pods.
2. **Separation of Control Plane vs. Worker Nodes (`roadwatch-k8s-cp` vs. `worker-1` & `worker-2`):** The control plane is tainted (`node-role.kubernetes.io/control-plane:NoSchedule`) so application pods schedule exclusively on worker nodes, protecting `etcd` and `kube-apiserver` from application resource spikes.
3. **Zero Static AWS Credentials:** Every EC2 instance authenticates to AWS services using **IAM Instance Profiles** (short-lived STS tokens automatically rotated via IMDSv2). No AWS access keys or secret keys are stored on disk, in Jenkins, or in Kubernetes Secrets.
4. **HTTPS Edge via AWS CloudFront:** CloudFront terminates TLS (`https://d7wo3mfkaafg6.cloudfront.net`) with an AWS-managed certificate, enforcing `HTTP → HTTPS` redirection for the RoadWatch app, Grafana, and Headlamp without requiring a purchased custom domain.
5. **100% Terraform Managed:** All new resources are codified in Terraform so the entire environment can be audited (`terraform plan`), scaled (`worker_count`), or cleanly torn down (`terraform destroy`) without affecting pre-existing AWS resources.

---

## 2. Why These AWS Services (and Why Not Alternatives)

| Decision | Chosen Option | Purpose | Why Not the Alternative? |
| --- | --- | --- | --- |
| **Infrastructure Provisioning** | **Terraform (`infra/aws-k8s/`, `infra/aws-cicd/`)** | Declarative IaC for EC2, IAM, SGs, ECR, CloudFront | **AWS Console (ClickOps)** cannot be version-controlled or audited for drift; **CloudFormation** is AWS-locked and harder to read/modularize |
| **Compute Sizing** | **`m7i-flex.large` (CP), `c7i-flex.large` (Workers), `t3.small` (Jenkins)** | Right-sized RAM/CPU (8 GB for CP + Monitoring, 4 GB per Worker, 2 GB + swap for Jenkins) | **`t3.micro` (1 GB RAM)** OOM-kills `kubeadm`, Calico, and Prometheus; **`t3.medium`** is not Free-Tier eligible on this account |
| **Container Registry** | **AWS ECR (Private)** | Stores versioned `roadwatch-backend` & `roadwatch-frontend` images | **Docker Hub** has pull rate limits and requires static passwords; ECR authenticates natively via IAM Instance Profiles and scans on push |
| **HTTPS Edge** | **AWS CloudFront (`E12AXPU2NHAJZ`)** | Terminates TLS (`https://d7wo3mfkaafg6.cloudfront.net`) with HTTP→HTTPS redirect | **Raw EC2 IP** only supports plain HTTP (insecure for JWTs, Grafana, Headlamp); **AWS ALB** incurs hourly fixed charges and still needs a custom domain + ACM cert for HTTPS |
| **AWS Auth on EC2** | **IAM Instance Profiles** | Grants scoped ECR access to Jenkins & K8s nodes | **Static IAM Access Keys (`AWS_ACCESS_KEY_ID`)** never expire automatically and risk credential leakage if committed or stolen |
| **Database** | **Neon PostgreSQL (`ap-southeast-1`)** | Stores tickets, reports, and users across multiple backend replicas | **SQLite** cannot handle multi-node concurrent writes; **AWS RDS** adds extra billable compute/storage overhead |

---

## 3. Complete AWS Resource Inventory

### 2.1 EC2 Compute Instances

| Name | Instance ID | Instance Type | vCPU / RAM | Root Volume | Public IP | Private IP | Installed Stack & Role |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **`roadwatch-jenkins`** | `i-0b4e314bdd29d574f` | `t3.small` | 2 vCPU / 2 GB (+2 GB swap) | 30 GB `gp3` | `18.143.139.31` | `172.31.32.27` | Ubuntu 24.04 LTS, Jenkins LTS, Java 21, Docker Engine, Git, AWS CLI v2, `kubectl`, Helm v3, Node Exporter (`:9100`), Jenkins `/prometheus` |
| **`roadwatch-k8s-cp`** | `i-0b4c7d5412a589a27` | `m7i-flex.large` | 2 vCPU / 8 GB | 40 GB `gp3` | `13.229.211.141` | `172.31.46.37` | Ubuntu 24.04 LTS, `containerd` (no Docker), `kubeadm`/`kubelet`/`kubectl` v1.31.14, Calico VXLAN, Metrics Server, Local Path Provisioner, Prometheus + Grafana + Alertmanager (`monitoring`), Headlamp (`/k8s`) |
| **`roadwatch-k8s-worker-1`** | `i-00fccd03a1f8d0cae` | `c7i-flex.large` | 2 vCPU / 4 GB | 30 GB `gp3` | `47.129.229.182` | `172.31.39.47` | Ubuntu 24.04 LTS, `containerd`, `kubelet`, `ecr-credential-provider`, Ingress-NGINX (`:80`), `roadwatch-backend` ×2, `roadwatch-frontend` ×1, Node Exporter, **CloudFront origin** |
| **`roadwatch-k8s-worker-2`** | `i-0263a4e0feab98444` | `c7i-flex.large` | 2 vCPU / 4 GB | 30 GB `gp3` | `56.10.189.211` | `172.31.32.151` | Ubuntu 24.04 LTS, `containerd`, `kubelet`, `ecr-credential-provider`, Ingress-NGINX (`:80`), `roadwatch-frontend` ×1, Node Exporter |
| `roadwatch-app` *(legacy)* | `i-0d9678b73a6b3bba1` | `t3.small` | 2 vCPU / 2 GB | 20 GB `gp3` | `13.229.82.40` | `172.31.40.157` | Preserved untouched from initial 2-EC2 Docker Compose deployment |
| `dump-detection` *(external ML)* | `i-060780cf7ac3abb2c` | `t3.small` | 2 vCPU / 2 GB | — | `47.129.70.209` | `172.31.29.187` | Pre-existing YOLO ML inference server behind `https://d27aph0gu4g2ie.cloudfront.net` (untouched) |

> **Free Tier Eligibility:** All four active instance types (`t3.small`, `m7i-flex.large`, `c7i-flex.large`) were selected specifically because they are verified AWS Free Tier eligible in `ap-southeast-1` on account `387030538614`.

### 2.2 AWS CloudFront Distribution (HTTPS Edge)
- **Distribution ID:** `E12AXPU2NHAJZ`
- **Public Domain:** `https://d7wo3mfkaafg6.cloudfront.net`
- **Origin:** `ec2-47-129-229-182.ap-southeast-1.compute.amazonaws.com` (HTTP port `80`, `origin_read_timeout = 60s`)
- **Viewer Protocol Policy:** `redirect-to-https` (automatic TLS termination with CloudFront default SSL certificate)
- **Cache & Origin Request Policies:**
  - `CachingDisabled` (`4135ea2d-6df8-44a3-9df3-4b5a84be39ad`) — prevents stale API, auth, or dashboard responses
  - `AllViewer` (`216adef6-5c7f-47e4-b989-5492eafa07d3`) — forwards `Authorization` Bearer JWTs, cookies, and query parameters required by FastAPI, Grafana, and Headlamp
- **Allowed HTTP Methods:** `GET`, `HEAD`, `OPTIONS`, `PUT`, `POST`, `PATCH`, `DELETE`

### 2.3 AWS ECR (Private Container Registry)
- **`roadwatch-backend`:** `387030538614.dkr.ecr.ap-southeast-1.amazonaws.com/roadwatch-backend`
- **`roadwatch-frontend`:** `387030538614.dkr.ecr.ap-southeast-1.amazonaws.com/roadwatch-frontend`
- **Security & Retention:** Image vulnerability scanning enabled (`scanOnPush = true`); lifecycle policy automatically expires images beyond the **10 most recent tags** to control storage costs.

### 2.4 IAM Roles & Instance Profiles (Least Privilege)

| IAM Role | Instance Profile | Attached To | Exact Permissions |
| --- | --- | --- | --- |
| `roadwatch-jenkins-role` | `roadwatch-jenkins-profile` | `roadwatch-jenkins` | `ecr:GetAuthorizationToken` (`*`) + ECR push/pull/describe actions scoped **only** to `arn:aws:ecr:ap-southeast-1:387030538614:repository/roadwatch-*` |
| `roadwatch-k8s-role` | `roadwatch-k8s-profile` | `roadwatch-k8s-cp`, `worker-1`, `worker-2` | `ecr:GetAuthorizationToken` (`*`) + **read-only** ECR pull (`BatchCheckLayerAvailability`, `GetDownloadUrlForLayer`, `BatchGetImage`, `DescribeImages`) scoped **only** to `roadwatch-*` |

### 2.5 Security Groups (Network Firewall Matrix)

| Security Group | ID | Inbound Port / Protocol | Allowed Source | Purpose |
| --- | --- | --- | --- | --- |
| **`roadwatch-jenkins-sg`** | `sg-0a38baa0107ef6ff1` | TCP `22` | `154.192.12.59/32` | Admin SSH only |
| | | TCP `8080` | `154.192.12.59/32` + GitHub Webhook CIDRs + `roadwatch-k8s-sg` | Jenkins UI (admin), GitHub webhooks, Prometheus `/prometheus` scrape |
| | | TCP `9100` | `roadwatch-k8s-sg` | Prometheus Node Exporter scrape over private VPC |
| **`roadwatch-k8s-sg`** | `sg-08abfd858be618663` | TCP `22` | `154.192.12.59/32` + `roadwatch-jenkins-sg` | Admin & Jenkins SSH |
| | | TCP `6443` | `roadwatch-jenkins-sg` + `154.192.12.59/32` | **Kubernetes API (NEVER public)** |
| | | TCP `80`, `443` | `0.0.0.0/0` | Ingress-NGINX (CloudFront & direct HTTP) |
| | | All Traffic (`-1`) | Self (`sg-08abfd858be618663`) | Intra-cluster control-plane ↔ worker Calico VXLAN, kubelet, DNS, Prometheus |

---

## 3. Managing Infrastructure with Terraform

The Kubernetes & CloudFront stack is fully codified in [`infra/aws-k8s/`](../infra/aws-k8s/):
- `versions.tf` — Terraform `>= 1.5.0` and AWS provider `~> 5.0`
- `variables.tf` — Region, VPC/Subnet, AMI, instance types, `worker_count = 2`
- `main.tf` — IAM role/profile, Security Group + Jenkins scrape rules, Control Plane EC2, Worker EC2s, CloudFront distribution
- `outputs.tf` — Outputs Control Plane IP, Worker IPs, and CloudFront HTTPS URL
- `userdata-k8s-cp.sh` & `userdata-k8s-worker.sh` — Reproducible cloud-init bootstrap scripts

```bash
cd infra/aws-k8s

# Inspect drift (should report "No changes")
terraform plan

# Scale worker pool (e.g., add a 3rd worker node)
terraform apply -var="worker_count=3"

# Tear down ONLY the Kubernetes + CloudFront stack when finished learning
terraform destroy
```

---

## 4. Phase 11: Production Readiness & High Availability Roadmap

> **Important Architectural Limitation:** Although the cluster runs **2 worker nodes**, it has **1 control-plane node** (`roadwatch-k8s-cp`). That single control-plane node is a **single point of failure (SPOF)** for the Kubernetes API server and `etcd`. This environment does **not** provide full Kubernetes control-plane high availability.

To evolve this environment into a multi-AZ enterprise production platform:

1. **Control-Plane High Availability (3 Control-Plane Nodes):** Deploy 3 control-plane EC2 instances across `ap-southeast-1a`, `1b`, and `1c` (maintaining `etcd` Raft quorum if 1 AZ fails) behind an **AWS Network Load Balancer (NLB)** on TCP `6443`.
2. **Multi-Origin Load Balancing:** Place an **AWS Application Load Balancer (ALB)** or NLB in front of all worker nodes' Ingress-NGINX instances so CloudFront routes traffic evenly across every healthy worker instead of a single origin.
3. **External Managed Database & Multi-AZ Storage:** Migrate `DATABASE_URL` to managed PostgreSQL (Neon / AWS RDS Multi-AZ) and install the **AWS EBS CSI / EFS CSI Driver** so stateful PVCs survive node failures.
4. **Automated `etcd` Backups:** Schedule a systemd timer / CronJob running `etcdctl snapshot save` and encrypting + uploading snapshots to a versioned S3 bucket.
5. **Custom Domain & Automated TLS:** Register a domain in Route 53, attach an ACM certificate to CloudFront, and optionally enable `cert-manager` with Let's Encrypt inside Kubernetes.
6. **Centralized Log Aggregation:** Deploy **Grafana Loki + Promtail** (or Fluent Bit → CloudWatch Logs) so container logs are searchable in Grafana even after pods terminate.
