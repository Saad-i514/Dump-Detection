# Self-Managed Kubernetes Administration & Architecture Report

> **Kubernetes Version:** `v1.31.14` (bootstrapped with `kubeadm`)  
> **Container Runtime:** `containerd://2.4.2` (`SystemdCgroup = true`, **NO Docker Engine on K8s nodes**)  
> **CNI Networking:** Calico `v3.28.2` (`192.168.0.0/16` Pod CIDR, always-on **VXLAN** overlay)  
> **Namespaces:** `roadwatch` (application), `monitoring` (Prometheus/Grafana/Alertmanager), `ingress-nginx` (Ingress), `kubernetes-dashboard` (Headlamp), `local-path-storage` (PVCs)

---

## 1. Cluster Topology & Workload Placement

```mermaid
flowchart TB
    subgraph CP["Control Plane: ip-172-31-46-37 (m7i-flex.large, Tainted NoSchedule)"]
        API["kube-apiserver :6443\netcd | scheduler | controller-manager\nCoreDNS | Metrics Server"]
        MON["Namespace: monitoring\nPrometheus (5Gi PVC)\nGrafana (2Gi PVC)\nAlertmanager (1Gi PVC)\nkube-state-metrics"]
        HL["Namespace: kubernetes-dashboard\nHeadlamp Web UI (/k8s/)"]
    end

    subgraph W1["Worker 1: ip-172-31-39-47 (c7i-flex.large, workload=general)"]
        ING1["Ingress-NGINX (hostNetwork :80)"]
        BE1["roadwatch-backend (2/2 Replicas)\nHPA 2–5 | PVC 5Gi | /metrics"]
        FE1["roadwatch-frontend (Replica 1)\nHPA 2–5"]
        NE1["Calico CNI + Node Exporter + ECR Provider"]
    end

    subgraph W2["Worker 2: ip-172-31-32-151 (c7i-flex.large, workload=general)"]
        ING2["Ingress-NGINX (hostNetwork :80)"]
        FE2["roadwatch-frontend (Replica 2)\nHPA 2–5"]
        NE2["Calico CNI + Node Exporter + ECR Provider"]
    end

    CP <== "Calico VXLAN Overlay (192.168.0.0/16)" ==> W1
    CP <== "Calico VXLAN Overlay (192.168.0.0/16)" ==> W2
    W1 <== "Calico VXLAN Overlay (192.168.0.0/16)" ==> W2
```

### Why Calico Always-On VXLAN?
On AWS EC2, instances enforce **Source/Destination Check** by default, which drops raw unencapsulated pod-to-pod packets (`192.168.x.x`) traversing between nodes in the same VPC subnet. Configuring Calico's `Installation` resource with `encapsulation: VXLAN` wraps pod traffic inside standard UDP packets between EC2 private IPs (`172.31.x.x`), enabling reliable cross-node pod communication, DNS resolution, and full `NetworkPolicy` enforcement.

### Kubernetes Component Choices (Why Used & Why Not Alternatives)

| Component | Purpose | Why We Used It | Why Not Alternatives? |
| --- | --- | --- | --- |
| **`kubeadm` (Self-Managed K8s)** | Bootstraps standard Kubernetes v1.31 cluster | Full visibility into PKI certs, `etcd`, API server, kubelet, and node joining; zero EKS control-plane fee | **AWS EKS** costs ~\$73/mo just for the control plane; **k3s/Minikube** abstract away real `kubeadm` production administration |
| **`containerd`** | Runs pods on Control Plane & Worker nodes | CNCF-graduated, minimal CRI runtime with `SystemdCgroup = true` | **Docker Engine** is no longer supported directly by Kubernetes (`dockershim` removed) and wastes RAM on unused Docker CLI/build daemons |
| **Calico CNI (VXLAN)** | Pod IPAM, cross-node routing, and L3/L4 firewall | Enforces Kubernetes `NetworkPolicy` and works cleanly across AWS VPC subnets with VXLAN | **Flannel** has no `NetworkPolicy` support; **Cilium** requires heavier eBPF kernel setup for a learning cluster |
| **Ingress-NGINX (`hostNetwork`)** | HTTP routing (`/api`, `/docs`, `/grafana`, `/k8s/`, `/`) | Industry-standard L7 router supporting 60 MB uploads and 300s video timeouts on bare-metal/EC2 ports `80`/`443` | **`NodePort`** exposes ugly high ports (`30000–32767`); **`LoadBalancer`** requires an extra billable AWS ELB per service |
| **`local-path-provisioner`** | Dynamic `StorageClass` for Prometheus/Grafana PVCs | Zero-cost dynamic PVC provisioning on EC2 `gp3` volumes out of the box | **Manual `hostPath`** requires hand-creating PVs; **EBS CSI Driver** requires extra IAM/CSI setup (documented for Phase 11 HA) |
| **`metrics-server` + HPA** | Auto-scales pods (2–5 replicas at 75% CPU) | Lightweight official Kubernetes metrics API powering `kubectl top` and `HorizontalPodAutoscaler` | Manual `kubectl scale` cannot react automatically to traffic spikes |
| **Headlamp (`/k8s/`)** | Web UI for inspecting nodes, pods, logs, and events | Official Kubernetes SIG UI dashboard, lightweight single pod, modern UX, token auth | **Legacy `kubernetes-dashboard`** was retired/archived by Kubernetes SIG UI |

---

## 2. Secure Private AWS ECR Pulling (Zero Static Credentials)

AWS ECR authorization tokens expire every 12 hours. Storing a static `kubernetes.io/dockerconfigjson` Secret breaks image pulls after 12 hours unless a fragile CronJob rotates it.

Instead, every Kubernetes node uses the official Kubernetes **Kubelet Credential Provider** protocol (`credentialprovider.kubelet.k8s.io/v1`):
1. `/etc/default/kubelet` passes `--image-credential-provider-config=/etc/kubernetes/ecr-credential-provider-config.yaml` and `--image-credential-provider-bin-dir=/usr/local/bin`.
2. Whenever `kubelet` pulls an image matching `*.dkr.ecr.*.amazonaws.com`, it invokes `/usr/local/bin/ecr-credential-provider`.
3. The provider calls `aws ecr get-login-password` using the node's **EC2 IAM Instance Profile (`roadwatch-k8s-role`)** and returns a temporary token cached by `kubelet` for `6h`.
4. **Result:** Automatic token refresh, zero long-lived AWS credentials, and zero `imagePullSecrets` needed in Deployments.

---

## 3. Kubernetes Manifests Explained (`k8s/`)

| Manifest | Purpose & Production Settings |
| --- | --- |
| [`k8s/namespace.yaml`](../k8s/namespace.yaml) | Isolates all application resources in the `roadwatch` namespace. |
| [`k8s/configmap.yaml`](../k8s/configmap.yaml) | Stores non-secret runtime config (`ML_API_BASE_URL`, `ML_VIDEO_TIMEOUT_SECONDS=240.0`, `MAX_VIDEO_UPLOAD_SIZE_MB=50`, `CORS_ORIGINS`). |
| [`k8s/secret-template.yaml`](../k8s/secret-template.yaml) | Reference template only (never contains real secrets). The live `roadwatch-secrets` Secret (`DATABASE_URL`, `JWT_SECRET_KEY`) is created imperatively inside the cluster. |
| [`k8s/resource-quota.yaml`](../k8s/resource-quota.yaml) | Caps total `roadwatch` namespace usage (`requests.cpu: 1500m`, `limits.cpu: 3000m`, `limits.memory: 4Gi`, `pods: 15`) and sets default container `LimitRange` so no runaway pod can starve the cluster. |
| [`k8s/deployment.yaml`](../k8s/deployment.yaml) | Defines `roadwatch-backend` (2 replicas, `5Gi` PVC, CPU/memory requests & limits, `/api/v1/health` readiness & liveness probes, `RollingUpdate` with `maxUnavailable: 0` and `maxSurge: 1`, Prometheus scrape annotations) and `roadwatch-frontend` (2 replicas, `/` probes, limits, `RollingUpdate`). |
| [`k8s/service.yaml`](../k8s/service.yaml) | Internal `ClusterIP` Services for `roadwatch-backend:8000` (named port `http` for Prometheus `ServiceMonitor`) and `roadwatch-frontend:3000`. |
| [`k8s/ingress.yaml`](../k8s/ingress.yaml) | Ingress-NGINX routing rules: `/api`, `/docs`, `/redoc`, `/openapi.json`, `/uploads` → backend; `/` → frontend. Sets `proxy-body-size: 60m` and `proxy-read-timeout: 300s` for large video uploads. Deliberately omits `/metrics` so application metrics remain internal-only. |
| [`k8s/hpa.yaml`](../k8s/hpa.yaml) | HorizontalPodAutoscalers (`autoscaling/v2`) scaling both backend and frontend automatically between **2 and 5 replicas** at **75% average CPU utilization** using `metrics-server`. |
| [`k8s/network-policy.yaml`](../k8s/network-policy.yaml) | Calico-enforced ingress firewall rules: allows `roadwatch-backend:8000` only from `ingress-nginx`, `monitoring`, `roadwatch-frontend`, and cluster VPC/VXLAN CIDRs (`172.31.0.0/16`, `192.168.0.0/16`); allows `roadwatch-frontend:3000` only from `ingress-nginx` and cluster VPC/VXLAN CIDRs. |
| [`k8s/rbac-jenkins.yaml`](../k8s/rbac-jenkins.yaml) | Creates `jenkins-deployer` ServiceAccount + `Role` + `RoleBinding` granting **only** the permissions needed to deploy inside `roadwatch` (denied access to Secrets, `kube-system`, and `monitoring`). |

---

## 4. Day-2 Operations: Rolling Updates, Rollbacks, Database Switch & Dashboard

### 4.1 Rolling Updates & Rollback
```bash
# View deployment revision history (annotated with Jenkins build tags)
kubectl -n roadwatch rollout history deployment/roadwatch-backend
kubectl -n roadwatch rollout history deployment/roadwatch-frontend

# Roll back immediately to the previous healthy revision
kubectl -n roadwatch rollout undo deployment/roadwatch-backend
kubectl -n roadwatch rollout undo deployment/roadwatch-frontend

# Verify rollback completed
kubectl -n roadwatch rollout status deployment/roadwatch-backend --timeout=120s
```

### 4.2 Switching Backend Database to Neon PostgreSQL
```bash
ssh -i ~/.ssh/roadwatch-deploy-key.pem ubuntu@13.229.211.141

# Preserve existing JWT_SECRET_KEY while updating DATABASE_URL
kubectl -n roadwatch create secret generic roadwatch-secrets \
  --from-literal=DATABASE_URL="postgresql+asyncpg://user:pass@ep-xxx.aws.neon.tech/neondb?ssl=require" \
  --from-literal=JWT_SECRET_KEY="$(kubectl -n roadwatch get secret roadwatch-secrets -o jsonpath='{.data.JWT_SECRET_KEY}' | base64 -d)" \
  --dry-run=client -o yaml | kubectl apply -f -

kubectl -n roadwatch rollout restart deployment/roadwatch-backend
kubectl -n roadwatch rollout status deployment/roadwatch-backend
```

### 4.3 Accessing the Kubernetes Web UI (Headlamp)
- **URL:** `https://d7wo3mfkaafg6.cloudfront.net/k8s/`
- **Generate a 2-hour login token:**
  ```bash
  ssh -i ~/.ssh/roadwatch-deploy-key.pem ubuntu@13.229.211.141 \
    "kubectl -n kubernetes-dashboard create token dashboard-admin --duration=2h"
  ```
- **Switch UI language to English:** Open `https://d7wo3mfkaafg6.cloudfront.net/k8s/settings/general` and select **English**.

### 4.4 Scaling Beyond 2 Worker Nodes
1. Provision additional workers via Terraform: `cd infra/aws-k8s && terraform apply -var="worker_count=3"`.
2. On `roadwatch-k8s-cp`: `sudo kubeadm token create --print-join-command`.
3. SSH into the new worker and run `sudo <join-command>`.
4. Label the node: `kubectl label node <node-name> node-role.kubernetes.io/worker=worker workload=general`.

> **Reminder:** Even with multiple worker nodes, a single control-plane node remains a **single point of failure** for cluster control operations.
