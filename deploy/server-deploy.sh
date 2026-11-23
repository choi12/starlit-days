#!/bin/sh
# api 서버에서 배포 문서(infra/deploy.tf)가 root로 돌리는 배포 순서. 문서가 이 스크립트 앞에
# IMAGE_TAG 등 값과 compose.yaml·Caddyfile을 넣어 준다.
# 새 이미지로 마이그레이션을 먼저 돌리고, 성공하면 api·관리자 화면·앱 웹 체험판을 바꾼다. 바꾼 컨테이너가 상태 검사를
# 통과하지 못하면 직전 이미지로 되돌리고 실패로 끝낸다. 스키마는 되돌리지 않아서 마이그레이션은 옛 api와도 맞게 쓴다
# (apps/api/src/database/migrations/README.md).
# Systems Manager 문서는 여는 중괄호 두 개로 감싼 이름을 매개변수로 바꾸므로 이 파일에 그런 글자를 쓰지 않는다.
set -eu
cd /opt/starlit-days
umask 077

image="$ECR_REPOSITORY_URL:$IMAGE_TAG"
admin_image="$ADMIN_ECR_REPOSITORY_URL:$IMAGE_TAG"
demo_image="$DEMO_ECR_REPOSITORY_URL:$IMAGE_TAG"
# 세 저장소는 같은 계정·지역의 레지스트리에 있다
registry=${ECR_REPOSITORY_URL%%/*}

cleanup() {
  docker logout "$registry" > /dev/null 2>&1 || true
  rm -f migration.env .env.next
}
trap cleanup EXIT

# 서버 역할 정책(infra/ec2.tf)에 적은 GetParameters로 읽는다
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

echo "== 이미지 받기: $image $admin_image $demo_image"
aws ecr get-login-password --region "$AWS_REGION" |
  docker login --username AWS --password-stdin "$registry" > /dev/null
docker pull --quiet "$image"
docker pull --quiet "$admin_image"
docker pull --quiet "$demo_image"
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
previous_admin_image=$(sed -n 's/^ADMIN_IMAGE=//p' .env 2> /dev/null || true)
previous_demo_image=$(sed -n 's/^DEMO_IMAGE=//p' .env 2> /dev/null || true)

# compose가 읽는 값. 비밀번호가 들어 있어서 root만 읽는다(umask 077)
write_env() {
  cat > .env.next << EOF
API_IMAGE=$1
ADMIN_IMAGE=$2
DEMO_IMAGE=$3
API_DOMAIN=$API_DOMAIN
ADMIN_DOMAIN=$ADMIN_DOMAIN
DEMO_DOMAIN=$DEMO_DOMAIN
DB_HOST=$DB_HOST
DB_USER=starlit_app
DB_PASSWORD=$app_password
DB_NAME=$DB_NAME
EOF
  mv .env.next .env
}

echo "== api·관리자 화면·체험판 바꾸기"
write_env "$image" "$admin_image" "$demo_image"
if ! docker compose up --detach --wait --wait-timeout 120; then
  echo "새 컨테이너가 상태 검사를 통과하지 못했다" >&2
  docker compose logs --tail 30 api admin demo >&2 || true
  if [ -n "$previous_image" ] && [ "$previous_image" != "$image" ]; then
    # 직전 배포에 관리자 화면·체험판이 없었으면 compose가 요구하는 그 이미지 자리에 새 이미지를 쓴다
    previous_admin_image=${previous_admin_image:-$admin_image}
    previous_demo_image=${previous_demo_image:-$demo_image}
    echo "== 직전 이미지로 되돌리기: $previous_image $previous_admin_image $previous_demo_image" >&2
    write_env "$previous_image" "$previous_admin_image" "$previous_demo_image"
    docker compose up --detach --wait --wait-timeout 120 >&2 || true
    echo "스키마는 새 판 그대로다. 위 「== 마이그레이션」에서 실행한 마이그레이션은 되돌리지 않았다" >&2
  fi
  exit 1
fi

# compose는 Caddyfile 내용이 바뀐 것을 모르고 Caddy를 그대로 둔다. 연결을 끊지 않고 설정을 다시 읽게 한다.
# 새 설정이 잘못되면 Caddy는 지금 설정으로 계속 돌고 배포는 실패로 끝난다
echo "== Caddy 설정 다시 읽기"
docker compose exec -T -w /etc/caddy caddy caddy reload

# 다음 배포에서 되돌릴 이미지는 지금 도는 이미지들이라 남고, 쓰지 않는 이미지만 지운다
echo "== 쓰지 않는 이미지 지우기"
docker image prune --all --force > /dev/null
docker compose ps
