#!/usr/bin/env bash
set -euo pipefail

APP_DIR="/opt/roadwatch"
AWS_REGION="${1:?AWS_REGION required}"
ECR_REGISTRY="${2:?ECR_REGISTRY required}"
NEW_TAG="${3:?NEW_TAG required}"

cd "${APP_DIR}"

if [ ! -f "${APP_DIR}/.env" ]; then
  echo "ERROR: ${APP_DIR}/.env is missing. Create it from .env.prod.example before deploying." >&2
  exit 1
fi

PREV_TAG=""
if [ -f "${APP_DIR}/.current_tag" ]; then
  PREV_TAG="$(cat "${APP_DIR}/.current_tag")"
fi

echo "==> Authenticating Application EC2 with ECR (${AWS_REGION}) via IAM instance profile..."
aws ecr get-login-password --region "${AWS_REGION}" | docker login --username AWS --password-stdin "${ECR_REGISTRY}"

write_image_env() {
  local tag="$1"
  cat > "${APP_DIR}/.env.images" <<EOF
BACKEND_IMAGE=${ECR_REGISTRY}/roadwatch-backend:${tag}
FRONTEND_IMAGE=${ECR_REGISTRY}/roadwatch-frontend:${tag}
EOF
}

wait_for_health() {
  local attempts=30
  local i
  for i in $(seq 1 "${attempts}"); do
    if curl -fsS http://127.0.0.1/nginx-health >/dev/null 2>&1 \
      && curl -fsS http://127.0.0.1/api/v1/health | grep -q '"healthy"' \
      && curl -fsS -o /dev/null http://127.0.0.1/; then
      echo "==> Health check passed on attempt ${i}/${attempts}."
      return 0
    fi
    echo "    Waiting for application health (${i}/${attempts})..."
    sleep 3
  done
  return 1
}

echo "==> Pulling new images for tag: ${NEW_TAG}"
write_image_env "${NEW_TAG}"
docker compose --env-file "${APP_DIR}/.env" --env-file "${APP_DIR}/.env.images" pull backend frontend

echo "==> Deploying new containers..."
docker compose --env-file "${APP_DIR}/.env" --env-file "${APP_DIR}/.env.images" up -d --remove-orphans

if wait_for_health; then
  echo "${NEW_TAG}" > "${APP_DIR}/.current_tag"
  if [ -n "${PREV_TAG}" ] && [ "${PREV_TAG}" != "${NEW_TAG}" ]; then
    echo "${PREV_TAG}" > "${APP_DIR}/.previous_tag"
  fi
  docker image prune -f >/dev/null 2>&1 || true
  echo "==> Deployment of ${NEW_TAG} succeeded."
  exit 0
fi

echo "ERROR: Health check failed for tag ${NEW_TAG}!" >&2
docker compose --env-file "${APP_DIR}/.env" --env-file "${APP_DIR}/.env.images" logs --tail=50 >&2 || true

if [ -n "${PREV_TAG}" ] && [ "${PREV_TAG}" != "${NEW_TAG}" ]; then
  echo "==> Rolling back to previous working tag: ${PREV_TAG}" >&2
  write_image_env "${PREV_TAG}"
  docker compose --env-file "${APP_DIR}/.env" --env-file "${APP_DIR}/.env.images" pull backend frontend || true
  docker compose --env-file "${APP_DIR}/.env" --env-file "${APP_DIR}/.env.images" up -d --remove-orphans
  if wait_for_health; then
    echo "==> Rollback to ${PREV_TAG} succeeded." >&2
  else
    echo "CRITICAL: Rollback to ${PREV_TAG} also failed health check!" >&2
  fi
fi

exit 1
