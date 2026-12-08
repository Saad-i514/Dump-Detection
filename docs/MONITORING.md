# Monitoring, Observability & Alerting Report (Prometheus + Grafana + Alertmanager)

> **Helm Release:** `monitoring` (`prometheus-community/kube-prometheus-stack`) in namespace `monitoring`  
> **Configuration Files:** [`k8s/monitoring/kube-prometheus-values.yaml`](../k8s/monitoring/kube-prometheus-values.yaml), [`servicemonitor-roadwatch.yaml`](../k8s/monitoring/servicemonitor-roadwatch.yaml), [`alerts-roadwatch.yaml`](../k8s/monitoring/alerts-roadwatch.yaml), [`dashboards.yaml`](../k8s/monitoring/dashboards.yaml)  
> **Grafana HTTPS URL:** `https://d7wo3mfkaafg6.cloudfront.net/grafana` *(Username: `admin`; password in `/root/grafana-admin-pass` on Control Plane)*

---

## 1. Observability Architecture

```mermaid
flowchart LR
    subgraph Targets["Metrics Sources (Private VPC & Cluster)"]
        NE_K8S["Node Exporter DaemonSet\n(Control Plane + Worker 1 + Worker 2)"]
        NE_J["Jenkins EC2 Node Exporter\n(172.31.32.27:9100)"]
        J_PROM["Jenkins Prometheus Plugin\n(172.31.32.27:8080/prometheus)"]
        KSM["kube-state-metrics & kubelet\n(Nodes, Pods, Deployments, Restarts)"]
        APP["RoadWatch FastAPI Backend\n(/metrics via ServiceMonitor)"]
    end

    Targets -- "15s–30s Scrape" --> PROM["Prometheus Server\n(ClusterIP Only, 5Gi PVC, 7d Retention)"]
    PROM -- "PromQL Datasource" --> GRAF["Grafana\n(2Gi PVC, 27 Dashboards,\nHTTPS /grafana)"]
    PROM -- "9 Alert Rules" --> AM["Alertmanager\n(ClusterIP Only, 1Gi PVC,\nSMTP-Ready)"]
```

### Persistent Storage (Survives Pod & Node Restarts)
All stateful monitoring components are backed by `local-path` PersistentVolumeClaims so historical metrics, alert silences, and Grafana dashboards persist across restarts:
- **Prometheus TSDB:** `5Gi` PVC (`retention: 7d`)
- **Grafana Database & Plugins:** `2Gi` PVC (plus sidecar auto-discovery of ConfigMaps labeled `grafana_dashboard: "1"` and `grafana_datasource: "1"`)
- **Alertmanager State:** `1Gi` PVC
- **Grafana Loki Log Store:** `5Gi` PVC (`SingleBinary` mode, `retention_period: 168h` / 7 days, `ClusterIP` only — never exposed publicly), fed by **Promtail** `DaemonSet` across all 3 Kubernetes nodes (`control-plane`, `worker-1`, `worker-2`) collecting logs from all 9 namespaces (`roadwatch`, `ingress-nginx`, `monitoring`, `kubernetes-dashboard`, `kube-system`, `calico-*`)

### Centralized Log Aggregation (Grafana Loki + Promtail)
- **Live Logs Dashboard:** `https://d7wo3mfkaafg6.cloudfront.net/grafana/d/roadwatch-loki-logs/roadwatch-centralized-logs-loki`
- **Ad-hoc LogQL Exploration:** Open **Grafana → Explore → Loki** and query any pod or namespace, e.g.:
  - `{namespace="roadwatch", app="roadwatch-backend"}`
  - `{namespace="roadwatch"} |~ "(?i)error|exception|traceback"`
  - `{namespace="ingress-nginx"} |= " 50"`
- **Why Loki + Promtail (and Why Not ELK / Elasticsearch)?** Loki indexes only Kubernetes metadata labels (namespace, pod, app) instead of full-text log bodies, using **~5–10× less RAM** than Elasticsearch/Kibana while integrating natively with Grafana alongside Prometheus metrics.

### Why `kube-prometheus-stack` (and Why Not Alternatives)?
| Component | Purpose | Why We Used It | Why Not Alternatives? |
| --- | --- | --- | --- |
| **Prometheus + Operator (`kube-prometheus-stack`)** | Pull-based time-series database + declarative `ServiceMonitor`/`PrometheusRule` CRDs | CNCF standard for Kubernetes; auto-discovers pods, nodes, and services with zero manual IP config; free & self-hosted | **AWS CloudWatch** charges per custom metric/dashboard and lacks native PromQL/Kubernetes `ServiceMonitor` discovery; **Datadog/New Relic** are expensive commercial SaaS |
| **Grafana (Sidecar Provisioning)** | Visualizes 27 dashboards over HTTPS (`/grafana`) | Dashboards are stored as Kubernetes ConfigMaps in Git, so they survive pod restarts and cluster rebuilds automatically | Manually clicking/building dashboards in UI loses work if Grafana is recreated |
| **Alertmanager** | Deduplicates, groups, silences, and routes firing alerts | Separates alert evaluation (Prometheus) from alert delivery/grouping, preventing alert storms | Simple cron/bash health scripts lack grouping, `for:` hold windows, and silencing |
| **FastAPI `prometheus-fastapi-instrumentator`** | Exposes `/metrics` (RPS, status codes, latency histograms) directly from backend | Zero-overhead in-process HTTP instrumentation with exact per-route latency quantiles | Parsing Nginx access logs with external log shippers adds latency and extra containers |
| **Node Exporter + `kube-state-metrics`** | Hardware telemetry (CPU/RAM/disk/net) + K8s object states (restarts, `CrashLoopBackOff`) | Together they give full visibility from Linux kernel up to Kubernetes Deployments | `metrics-server` alone only tracks momentary CPU/RAM for HPA and keeps no history or pod-state metrics |

---

## 2. Four Pillars of Telemetry Monitored

| Pillar | Scrape Source / Job | Key Metrics Collected |
| --- | --- | --- |
| **1. EC2 Infrastructure** | `node-exporter` (all 3 K8s nodes) + `jenkins-node-exporter` (`172.31.32.27:9100`) | CPU utilization, RAM consumption, root disk usage, disk I/O latency, network RX/TX bytes, load average, system uptime, host availability (`up`) |
| **2. Kubernetes Cluster** | `kube-state-metrics`, `kubelet`, `apiserver`, `coredns` | Node `Ready` condition, pod phase (`Running`/`Pending`/`Failed`), container restarts, `CrashLoopBackOff`, deployment desired vs. available replicas, namespace CPU/memory quotas |
| **3. Jenkins CI/CD** | `jenkins-metrics` (`172.31.32.27:8080/prometheus`) | Jenkins availability, executor usage, total/success/failed build counts, build duration, JVM heap utilization |
| **4. RoadWatch Application** | `roadwatch-backend` (`ServiceMonitor` scraping `/metrics` via `prometheus-fastapi-instrumentator`) | HTTP request rate (`http_requests_total`), response status breakdown (`2xx`/`4xx`/`5xx`), P50/P95 request latency (`http_request_duration_seconds_bucket`), error rate %, backend pod availability |

---

## 3. Provisioned Grafana Dashboards (27 Total — 7 Core Views)

Grafana automatically loads Prometheus as its default datasource and mounts **27 dashboards** (25 curated `kube-prometheus-stack` dashboards + 2 custom RoadWatch ConfigMaps). The 7 primary operational dashboards are:

1. **EC2 Infrastructure:** `Node Exporter / Nodes` — CPU, memory, filesystem usage, disk I/O, and network traffic per EC2 host (including Jenkins EC2 and all 3 K8s nodes).
2. **Kubernetes Cluster:** `Kubernetes / Compute Resources / Cluster` — Cluster-wide CPU/memory requests, limits, and namespace breakdown.
3. **Kubernetes Node:** `Kubernetes / Compute Resources / Node (Pods)` — Per-node workload distribution across Control Plane, Worker 1, and Worker 2.
4. **Kubernetes Pod:** `Kubernetes / Compute Resources / Pod` — Container-level CPU throttling, memory working set, and network throughput.
5. **Jenkins CI/CD:** `RoadWatch - Jenkins CI/CD & EC2` *(custom provisioned)* — Jenkins UP status, executors in use, build success/failure trends, JVM heap, and Jenkins EC2 CPU/RAM.
6. **Application Performance:** `RoadWatch - Application Performance` *(custom provisioned)* — Backend targets UP, requests/sec, HTTP 5xx error rate %, P50 & P95 latency, and status-code time series.
7. **Prometheus Health:** `Prometheus / Overview` — Scrape duration, active series, rule evaluation health, and TSDB storage usage.

---

## 4. Alertmanager Rules & Email Notification Setup

All 9 custom alerting rules are deployed via [`k8s/monitoring/alerts-roadwatch.yaml`](../k8s/monitoring/alerts-roadwatch.yaml) with tuned `for:` evaluation windows to avoid transient alert noise:

| Group | Alert Name | Trigger Condition | Evaluation Window | Severity |
| --- | --- | --- | --- | --- |
| `roadwatch.infrastructure` | `HighHostCpuUsage` | Host CPU > `80%` | `5m` | warning |
| `roadwatch.infrastructure` | `HighHostMemoryUsage` | Host RAM > `85%` | `5m` | warning |
| `roadwatch.infrastructure` | `HighHostDiskUsage` | Non-tmpfs disk > `85%` | `5m` | critical |
| `roadwatch.kubernetes` | `KubernetesNodeUnavailable` | Node `Ready == 0` | `2m` | critical |
| `roadwatch.kubernetes` | `PodCrashLooping` | Container in `CrashLoopBackOff` | `3m` | critical |
| `roadwatch.kubernetes` | `RepeatedContainerRestarts` | > `3` restarts in `15m` | `2m` | warning |
| `roadwatch.kubernetes` | `DeploymentFailedReplicas` | Available != Desired (`roadwatch`) | `5m` | critical |
| `roadwatch.application` | `RoadWatchApplicationUnavailable` | Zero backend pods `up` | `1m` | critical |
| `roadwatch.application` | `HighApplicationErrorRate` | HTTP 5xx > `5%` over `5m` | `3m` | critical |

### Enabling SMTP Email Alerts
Uncomment the `email_configs` block in [`k8s/monitoring/kube-prometheus-values.yaml`](../k8s/monitoring/kube-prometheus-values.yaml) (keeping SMTP passwords out of Git via `--set` or a Kubernetes Secret) and run:
```bash
helm upgrade monitoring prometheus-community/kube-prometheus-stack \
  --namespace monitoring -f k8s/monitoring/kube-prometheus-values.yaml --reuse-values
```

### Accessing Prometheus & Alertmanager UIs Privately
Neither Prometheus nor Alertmanager is exposed publicly. Access them via SSH port-forward:
```bash
# Prometheus UI → http://localhost:9090
ssh -i ~/.ssh/roadwatch-deploy-key.pem -L 9090:127.0.0.1:9090 ubuntu@13.229.211.141 \
  "kubectl -n monitoring port-forward svc/monitoring-kube-prometheus-prometheus 9090:9090"

# Alertmanager UI → http://localhost:9093
ssh -i ~/.ssh/roadwatch-deploy-key.pem -L 9093:127.0.0.1:9093 ubuntu@13.229.211.141 \
  "kubectl -n monitoring port-forward svc/monitoring-kube-prometheus-alertmanager 9093:9093"
```
