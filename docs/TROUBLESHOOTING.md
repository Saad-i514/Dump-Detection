# Operations & Troubleshooting Runbook

This runbook provides copy-paste diagnostic, recovery, and rollback commands for every layer of the RoadWatch platform.

---

## 1. Quick Health Check (Run From Local Machine)

```powershell
# Verify all HTTPS CloudFront endpoints (expect HTTP 200 on all 4)
$cf = "https://d7wo3mfkaafg6.cloudfront.net"
curl.exe -sS -o NUL -w "Frontend /       -> HTTP %{http_code} (%{time_total}s)`n" "$cf/"
curl.exe -sS -o NUL -w "Swagger /docs    -> HTTP %{http_code} (%{time_total}s)`n" "$cf/docs"
curl.exe -sS -w " | HTTP %{http_code}`n" "$cf/api/v1/health"
curl.exe -sS -w " | HTTP %{http_code}`n" "$cf/grafana/api/health"
curl.exe -sS -L -o NUL -w "Headlamp /k8s/   -> HTTP %{http_code} (%{time_total}s)`n" "$cf/k8s/"
```

---

## 2. Kubernetes Cluster, Pods & Networking

```bash
ssh -i ~/.ssh/roadwatch-deploy-key.pem ubuntu@13.229.211.141

# 1. Inspect all 3 nodes (Control Plane + Worker 1 + Worker 2)
kubectl get nodes -o wide
kubectl top nodes

# 2. Inspect RoadWatch pods, services, ingress, HPA, PVCs, NetworkPolicies
kubectl -n roadwatch get pods,svc,ingress,hpa,pvc,networkpolicy -o wide
kubectl -n roadwatch get events --sort-by='.lastTimestamp' | tail -n 20

# 3. Stream live application logs
kubectl -n roadwatch logs -l app=roadwatch-backend --tail=100 -f
kubectl -n roadwatch logs -l app=roadwatch-frontend --tail=100 -f

# 4. Verify Calico VXLAN overlay & Ingress-NGINX DaemonSet
kubectl get installation default -o jsonpath='{.spec.calicoNetwork.ipPools}' && echo ""
kubectl -n ingress-nginx get pods -o wide
```

### Common Kubernetes Symptoms & Fixes
- **Pods stuck in `ImagePullBackOff`:** Test the kubelet ECR credential provider on the affected worker node:
  ```bash
  echo '{"apiVersion":"credentialprovider.kubelet.k8s.io/v1","kind":"CredentialProviderRequest","image":"387030538614.dkr.ecr.ap-southeast-1.amazonaws.com/roadwatch-backend:latest"}' \
    | sudo /usr/local/bin/ecr-credential-provider | jq '{kind,cacheDuration,user:.auth[].username}'
  sudo journalctl -u kubelet -n 50 --no-pager
  ```
- **Cross-node timeouts between Ingress and Pods:** Ensure Calico `encapsulation` is `VXLAN` and `k8s/network-policy.yaml` includes both `172.31.0.0/16` and `192.168.0.0/16`.

---

## 3. Jenkins CI/CD Diagnostics

```bash
ssh -i ~/.ssh/roadwatch-deploy-key.pem ubuntu@18.143.139.31

# Check Jenkins service & Node Exporter
systemctl status jenkins node_exporter --no-pager

# Read Jenkins admin password
sudo cat /root/jenkins-admin-pass

# Inspect latest build console log
sudo sed 's/\x1b\[8mha:[^\x1b]*\x1b\[0m//g' /var/lib/jenkins/jobs/roadwatch-cicd/lastBuild/log | tail -n 80

# Verify Jenkins Prometheus metrics endpoint
curl -fsS http://127.0.0.1:8080/prometheus | head -n 15
```

- **GitHub Webhook not firing:** Verify your current IP or GitHub's latest `hooks` CIDRs from `https://api.github.com/meta` are present in `roadwatch-jenkins-sg` (`infra/aws-cicd/main.tf`).

---

## 4. Prometheus, Grafana & Headlamp Diagnostics

```bash
ssh -i ~/.ssh/roadwatch-deploy-key.pem ubuntu@13.229.211.141

# Check all monitoring pods, PVCs, ServiceMonitors, and Alert Rules
kubectl -n monitoring get pods,pvc,servicemonitor,prometheusrule

# Check live Prometheus scrape target health via ClusterIP
PROM_IP=$(kubectl -n monitoring get svc monitoring-kube-prometheus-prometheus -o jsonpath='{.spec.clusterIP}')
curl -fsS "http://${PROM_IP}:9090/api/v1/targets?state=active" \
  | python3 -c "import sys,json; [print(t['labels'].get('job'), t['health']) for t in json.load(sys.stdin)['data']['activeTargets']]"

# Retrieve Grafana admin password
sudo cat /root/grafana-admin-pass

# Generate a fresh 2-hour Headlamp Kubernetes Dashboard login token
kubectl -n kubernetes-dashboard create token dashboard-admin --duration=2h
```

---

## 5. Emergency Rollback Procedure

If a bad release ever reaches the cluster (note: Jenkins Stage 13 already rolls back automatically on rollout or health check failure):

```bash
ssh -i ~/.ssh/roadwatch-deploy-key.pem ubuntu@13.229.211.141

# 1. Inspect rollout history
kubectl -n roadwatch rollout history deployment/roadwatch-backend
kubectl -n roadwatch rollout history deployment/roadwatch-frontend

# 2. Roll back both deployments to the previous known-good revision
kubectl -n roadwatch rollout undo deployment/roadwatch-backend
kubectl -n roadwatch rollout undo deployment/roadwatch-frontend

# 3. Verify pods are healthy
kubectl -n roadwatch rollout status deployment/roadwatch-backend --timeout=120s
kubectl -n roadwatch rollout status deployment/roadwatch-frontend --timeout=120s
kubectl -n roadwatch get pods -o wide
```
