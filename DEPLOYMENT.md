# RoadWatch — Complete AWS DevOps, Kubernetes, Jenkins CI/CD & Monitoring Deployment

This repository runs a complete, Terraform-managed AWS DevOps platform using **Jenkins**, **Docker**, **AWS ECR**, **self-managed Kubernetes (`kubeadm` + `containerd`)**, **Prometheus**, **Grafana**, and **Alertmanager**.

## Live Endpoints (4-Instance Cluster + HTTPS CloudFront)
- **RoadWatch Application (HTTPS CloudFront)**: `https://d7wo3mfkaafg6.cloudfront.net/`
- **Backend Swagger API Docs**: `https://d7wo3mfkaafg6.cloudfront.net/docs`
- **Backend Health Check**: `https://d7wo3mfkaafg6.cloudfront.net/api/v1/health`
- **Grafana Monitoring Dashboards (HTTPS)**: `https://d7wo3mfkaafg6.cloudfront.net/grafana` *(username `admin`; password on K8s Control Plane at `/root/grafana-admin-pass`)*
- **Direct Worker Node Ingress**: `http://47.129.229.182/` & `http://56.10.189.211/`
- **Jenkins CI/CD Dashboard** *(restricted to admin IP)*: `http://18.143.139.31:8080` *(username `admin`; password on Jenkins EC2 at `/root/jenkins-admin-pass`)*

## Architecture Diagram

```mermaid
flowchart LR
    Dev["git push main"] --> GH["GitHub\nSaad-i514/Dump-Detection"]
    GH -- "Webhook :8080" --> J["EC2 #1: roadwatch-jenkins\n18.143.139.31 / 172.31.32.27\nJenkins + Docker + kubectl + Helm\n+ node_exporter + /prometheus"]
    J -- "IAM Push" --> ECR["AWS ECR\nroadwatch-backend\nroadwatch-frontend"]
    J -- "Private VPC :6443\n(Scoped K8s RBAC)" --> K8S["EC2 #2: roadwatch-k8s-cp\n13.229.211.141 / 172.31.46.37\ncontainerd + kubeadm + Calico\n+ Ingress-NGINX + Monitoring"]
    ECR -- "kubelet ecr-credential-provider\n(IAM role, 6h auto-refresh)" --> K8S
    K8S -- "Scrape :9100 & :8080/prometheus" --> J
    Users["Users"] -- "HTTP :80" --> K8S
    K8S -- "Async Video Jobs" --> ML["External ML Service\nd27aph0gu4g2ie.cloudfront.net"]
```

## Documentation Index
1. [AWS Infrastructure & Terraform](docs/AWS_INFRASTRUCTURE.md) — EC2s, VPC, IAM roles, Security Groups, Terraform, Phase 10 4-instance expansion, Phase 11 HA roadmap
2. [Kubernetes Operations](docs/KUBERNETES.md) — `kubeadm` + `containerd`, Calico CNI, ECR credential provider, `k8s/` manifests, HPA, rolling updates, rollback, worker expansion
3. [Jenkins CI/CD Pipeline](docs/JENKINS_CICD.md) — All 13 pipeline stages, plugins, GitHub webhook, RBAC credentials, automatic rollback
4. [Prometheus, Grafana & Alerting](docs/MONITORING.md) — `kube-prometheus-stack`, 7 provisioned dashboards, 9 alert rules, persistent PVCs
5. [Security Architecture](docs/SECURITY.md) — IAM least privilege, network isolation, RBAC, Calico NetworkPolicies
6. [Troubleshooting Runbook](docs/TROUBLESHOOTING.md) — Diagnostic commands and manual rollback procedures
