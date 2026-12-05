#!/usr/bin/env bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

apt-get update -y
apt-get install -y ca-certificates curl gnupg unzip openssl

# Install Docker Engine + Compose plugin (NO Jenkins on this instance)
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
  > /etc/apt/sources.list.d/docker.list
apt-get update -y
apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
systemctl enable --now docker

# Install AWS CLI v2
curl -fsSL "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o /tmp/awscliv2.zip
unzip -q /tmp/awscliv2.zip -d /tmp
/tmp/aws/install
rm -rf /tmp/aws /tmp/awscliv2.zip

usermod -aG docker ubuntu

mkdir -p /opt/roadwatch/nginx
JWT_SECRET="$(openssl rand -hex 32)"
cat > /opt/roadwatch/.env <<EOF
DATABASE_URL=sqlite+aiosqlite:////app/data/road_damage.db
ML_API_BASE_URL=https://d27aph0gu4g2ie.cloudfront.net
ML_API_TIMEOUT_SECONDS=30.0
ML_VIDEO_TIMEOUT_SECONDS=240.0
JWT_SECRET_KEY=${JWT_SECRET}
CORS_ORIGINS=["*"]
MAX_UPLOAD_SIZE_MB=10
MAX_VIDEO_UPLOAD_SIZE_MB=50
NEXT_PUBLIC_API_BASE_URL=/
APP_HTTP_PORT=80
EOF

chown -R ubuntu:ubuntu /opt/roadwatch
chmod 600 /opt/roadwatch/.env

touch /var/log/roadwatch-app-ready
