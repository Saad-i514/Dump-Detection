# Monitoring, Dashboards & Alerting Guide (Prometheus + Grafana)

## 1. Stack Overview (`monitoring` Namespace)
Installed via Helm chart `prometheus-community/kube-prometheus-stack` using [`k8s/monitoring/kube-prometheus-values.yaml`](../k8s/monitoring/kube-prometheus-values.yaml):
- **Prometheus**: `5Gi` persistent PVC (`local-path`), 7-day retention, ClusterIP only (**NOT exposed publicly**).
- **Grafana**: `2Gi` persistent PVC, authenticated HTTPS UI at `https://d7wo3mfkaafg6.cloudfront.net/grafana`, Prometheus auto-provisioned as default datasource, sidecar dashboard provisioning (`grafana_dashboard: "1"`).
  - Username: `admin`
  - Password: stored on `roadwatch-k8s-cp` at `/root/grafana-admin-pass` (`sudo cat /root/grafana-admin-pass`).
- **Alertmanager**: `1Gi` persistent PVC, ClusterIP only.
- **Node Exporter**: DaemonSet on Kubernetes nodes + systemd service on Jenkins EC2 (`172.31.32.27:9100`).
- **kube-state-metrics**: Exposes Kubernetes object states (nodes, pods, deployments, restarts, quotas).

## 2. Monitored Targets
1. **Infrastructure**: All 3 Kubernetes EC2 nodes (`node-exporter` DaemonSet on Control Plane, Worker 1, Worker 2) + Jenkins EC2 (`172.31.32.27:9100`)
2. **Kubernetes**: API server, kubelet, cAdvisor, CoreDNS, kube-state-metrics
3. **Jenkins**: `172.31.32.27:8080/prometheus` (via Jenkins Prometheus Metrics plugin)
4. **Application**: `roadwatch-backend` pods at `/metrics` via `ServiceMonitor` (`prometheus-fastapi-instrumentator`: request counts, status codes, latency histograms)

## 3. Provisioned Grafana Dashboards (Survive Restarts)
1. **Node Exporter / Nodes** *(built-in)* — EC2 CPU, RAM, disk, disk I/O, network, uptime
2. **Kubernetes / Compute Resources / Cluster** *(built-in)* — Cluster CPU, memory, namespace usage
3. **Kubernetes / Compute Resources / Node (Pods)** *(built-in)* — Per-node workload breakdown
4. **Kubernetes / Compute Resources / Pod** *(built-in)* — Per-pod CPU, memory, network, restarts
5. **Prometheus / Overview** *(built-in)* — Scrape health, TSDB head series, rule evaluation
6. **RoadWatch - Jenkins CI/CD & EC2** *(provisioned via ConfigMap)* — Jenkins UP, executors, build counts, JVM heap, Jenkins EC2 CPU/RAM
7. **RoadWatch - Application Performance** *(provisioned via ConfigMap)* — Backend UP, RPS, HTTP status breakdown, 5xx error rate, P50/P95 latency

## 4. Alertmanager Rules (`k8s/monitoring/alerts-roadwatch.yaml`)
| Alert | Condition | For | Severity |
| --- | --- | --- | --- |
| `HighHostCpuUsage` | CPU > 80% | 5m | warning |
| `HighHostMemoryUsage` | Memory > 85% | 5m | warning |
| `HighHostDiskUsage` | Disk > 85% | 5m | critical |
| `KubernetesNodeUnavailable` | Node `Ready == 0` | 2m | critical |
| `PodCrashLooping` | `CrashLoopBackOff` | 3m | critical |
| `RepeatedContainerRestarts` | > 3 restarts / 15m | 2m | warning |
| `DeploymentFailedReplicas` | Available != Desired (`roadwatch`) | 5m | critical |
| `RoadWatchApplicationUnavailable` | Backend UP == 0 | 1m | critical |
| `HighApplicationErrorRate` | HTTP 5xx > 5% | 3m | critical |

## 5. Accessing Prometheus & Alertmanager Securely (Port-Forward)
Because Prometheus and Alertmanager are not exposed publicly, access them via SSH tunnel + `kubectl port-forward`:
```bash
ssh -i ~/.ssh/roadwatch-deploy-key.pem -L 9090:127.0.0.1:9090 ubuntu@13.229.211.141 \
  "kubectl -n monitoring port-forward svc/monitoring-kube-prometheus-prometheus 9090:9090"
# Then open http://localhost:9090
```
