# Troubleshooting & Operations Runbook

## 1. Kubernetes Cluster & Pods
```bash
ssh -i ~/.ssh/roadwatch-deploy-key.pem ubuntu@13.229.211.141

# Check node, pods, HPA, and events
kubectl get nodes -o wide
kubectl -n roadwatch get pods,svc,ingress,hpa,pvc
kubectl -n roadwatch describe pod <pod-name>
kubectl -n roadwatch logs -l app=roadwatch-backend --tail=100 -f
kubectl top nodes
kubectl top pods -A
```

## 2. Verify Private ECR Credential Provider
```bash
echo '{"apiVersion":"credentialprovider.kubelet.k8s.io/v1","kind":"CredentialProviderRequest","image":"387030538614.dkr.ecr.ap-southeast-1.amazonaws.com/roadwatch-backend:latest"}' \
  | sudo /usr/local/bin/ecr-credential-provider | jq '{kind,cacheDuration,user:.auth[].username}'
sudo journalctl -u kubelet -n 50 --no-pager
```

## 3. Jenkins CI/CD Issues
```bash
ssh -i ~/.ssh/roadwatch-deploy-key.pem ubuntu@18.143.139.31
sudo journalctl -u jenkins -n 100 --no-pager
sudo tail -n 100 /var/lib/jenkins/jobs/roadwatch-cicd/lastBuild/log
systemctl status node_exporter
curl -fsS http://127.0.0.1:8080/prometheus | head -n 10
```

## 4. Prometheus, Grafana & Alertmanager
```bash
ssh -i ~/.ssh/roadwatch-deploy-key.pem ubuntu@13.229.211.141
kubectl -n monitoring get pods,pvc,servicemonitor,prometheusrule
kubectl -n monitoring logs -l app.kubernetes.io/name=grafana --tail=50
kubectl -n monitoring logs -l app.kubernetes.io/name=prometheus --tail=50

# Check active Prometheus targets via ClusterIP
PROM_IP=$(kubectl -n monitoring get svc monitoring-kube-prometheus-prometheus -o jsonpath='{.spec.clusterIP}')
curl -fsS "http://${PROM_IP}:9090/api/v1/targets?state=active" | head -c 1000

# Generate a fresh 2-hour Headlamp Kubernetes Dashboard login token
kubectl -n kubernetes-dashboard create token dashboard-admin --duration=2h
```

## 5. Emergency Rollback
```bash
kubectl -n roadwatch rollout undo deployment/roadwatch-backend
kubectl -n roadwatch rollout undo deployment/roadwatch-frontend
kubectl -n roadwatch rollout status deployment/roadwatch-backend --timeout=120s
```
