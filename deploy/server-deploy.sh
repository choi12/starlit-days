#!/bin/sh
# api 서버에서 배포 문서(infra/deploy.tf)가 root로 돌리는 배포 순서. 문서가 이 스크립트 앞에
# IMAGE_TAG 등 값과 compose.yaml·Caddyfile을 넣어 준다.
# 새 이미지로 마이그레이션을 먼저 돌리고, 성공하면 api를 바꾼다. 바꾼 api가 상태 검사를 통과하지 못하면
# 직전 이미지로 되돌리고 실패로 끝낸다.
# Systems Manager 문서는 여는 중괄호 두 개로 감싼 이름을 매개변수로 바꾸므로 이 파일에 그런 글자를 쓰지 않는다.
set -eu
cd /opt/starlit-days
umask 077

image="$ECR_REPOSITORY_URL:$IMAGE_TAG"
registry=${ECR_REPOSITORY_URL%%/*}

cleanup() {
  docker logout "$registry" > /dev/null 2>&1 || true
  rm -f migration.env .env.next
}
trap cleanup EXIT

# 서버 역할에는 GetParameters(복수형) 권한만 있다
read_password() {
  value=$(aws ssm get-parameters --region "$AWS_REGION" --names "$1" --with-decryption \
    --query 'Parameters[0].Value' --output text)
  if [ -z "$value" ] || [ "$value" = None ]; then
    echo "비밀번호를 읽지 못했다: $1" >&2
    exit 1
  fi
  printf '%s' "$value"
}
app_password=$(read_password "$APP_PASSWORD_PARAMETER")
migration_password=$(read_password "$MIGRATION_PASSWORD_PARAMETER")

echo "== 이미지 받기: $image"
aws ecr get-login-password --region "$AWS_REGION" |
  docker login --username AWS --password-stdin "$registry" > /dev/null
docker pull --quiet "$image"
docker logout "$registry" > /dev/null

# 표를 바꾸는 권한은 마이그레이션 계정에만 있다. 실패하면 여기서 멈추고 지금 도는 api는 그대로 둔다
echo "== 마이그레이션"
cat > migration.env << EOF
DB_HOST=$DB_HOST
DB_USER=starlit_migration
DB_PASSWORD=$migration_password
DB_NAME=$DB_NAME
DB_TLS=true
EOF
docker run --rm --env-file migration.env "$image" \
  node node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js
rm -f migration.env

previous_image=$(sed -n 's/^API_IMAGE=//p' .env 2> /dev/null || true)

# compose가 읽는 값. 비밀번호가 들어 있어서 root만 읽는다(umask 077)
write_env() {
  cat > .env.next << EOF
API_IMAGE=$1
API_DOMAIN=$API_DOMAIN
DB_HOST=$DB_HOST
DB_USER=starlit_app
DB_PASSWORD=$app_password
DB_NAME=$DB_NAME
EOF
  mv .env.next .env
}

echo "== api 바꾸기"
write_env "$image"
if ! docker compose up --detach --wait --wait-timeout 120; then
  echo "새 api가 상태 검사를 통과하지 못했다" >&2
  docker compose logs --tail 30 api >&2 || true
  if [ -n "$previous_image" ] && [ "$previous_image" != "$image" ]; then
    echo "== 직전 이미지로 되돌리기: $previous_image" >&2
    write_env "$previous_image"
    docker compose up --detach --wait --wait-timeout 120 >&2 || true
  fi
  exit 1
fi

# 다음 배포에서 되돌릴 이미지는 지금 도는 이미지라 남고, 쓰지 않는 이미지만 지운다
echo "== 쓰지 않는 이미지 지우기"
docker image prune --all --force > /dev/null
docker compose ps
