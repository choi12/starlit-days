#!/usr/bin/env bash
# RDS에 접속기록 데이터베이스와 마이그레이션·앱 계정을 만들고 비밀번호를 Parameter Store 값에 맞춘다. 맥에서 관리자 IAM 사용자로 돌린다
#
# 필요한 것: terraform apply가 끝난 infra/, aws login, Session Manager 플러그인, Docker(mysql:8.4.11 이미지의 클라이언트), jq
# 여러 번 돌려도 된다. 비밀번호를 바꿀 때(parameters.tf의 value_wo_version을 올린 뒤)도 이 스크립트로 맞춘다.
set -euo pipefail

cd "$(dirname "$0")/.."
export AWS_REGION=ap-northeast-2
local_port=13306

instance_id=$(terraform output -raw api_server_instance_id)
db_address=$(terraform output -raw db_address)
admin_secret_arn=$(terraform output -raw db_admin_secret_arn)

# Colima·Docker Desktop은 홈 폴더를 컨테이너에 공유하므로 작업 폴더를 홈 아래에 둔다
work_dir=$(mktemp -d "$HOME/.starlit-db.XXXXXX")
tunnel_pid=
cleanup() {
  if [[ -n $tunnel_pid ]]; then
    # aws 명령만 끄면 그 아래의 session-manager-plugin이 남아 포트를 잡고 있으므로 자식부터 끈다
    pkill -TERM -P "$tunnel_pid" 2> /dev/null || true
    kill "$tunnel_pid" 2> /dev/null || true
    # 끈 터널의 종료 알림(Terminated)을 숨긴다
    wait "$tunnel_pid" 2> /dev/null || true
  fi
  rm -rf "$work_dir"
}
trap cleanup EXIT

# RDS 서버 인증서를 검증할 CA 묶음 (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/UsingWithRDS.SSL.html)
curl -fsS https://truststore.pki.rds.amazonaws.com/ap-northeast-2/ap-northeast-2-bundle.pem -o "$work_dir/rds-ca.pem"

admin_password=$(aws secretsmanager get-secret-value --secret-id "$admin_secret_arn" \
  --query SecretString --output text | jq -r .password)
read_parameter() {
  aws ssm get-parameters --names "$1" --with-decryption --query 'Parameters[0].Value' --output text
}
app_password=$(read_parameter /starlit-days/db/app-password)
migration_password=$(read_parameter /starlit-days/db/migration-password)
for value in "$admin_password" "$app_password" "$migration_password"; do
  if [[ -z $value || $value == None || $value == null ]]; then
    echo "비밀번호를 읽지 못했다" >&2
    exit 1
  fi
done

# RDS는 사설 서브넷에 있어서 EC2를 거쳐 맥의 local_port로 잇는다
aws ssm start-session --target "$instance_id" \
  --document-name AWS-StartPortForwardingSessionToRemoteHost \
  --parameters "host=$db_address,portNumber=3306,localPortNumber=$local_port" \
  > "$work_dir/tunnel.log" 2>&1 &
tunnel_pid=$!
for _ in {1..30}; do
  grep -q 'Waiting for connections' "$work_dir/tunnel.log" && break
  sleep 1
done
if ! grep -q 'Waiting for connections' "$work_dir/tunnel.log"; then
  cat "$work_dir/tunnel.log" >&2
  exit 1
fi

# 비밀번호는 명령 인자로 넘기지 않는다. 관리자 비밀번호는 환경 변수로, 계정 비밀번호는 표준 입력의 SQL로 넘긴다.
# 포트 포워딩 주소라 호스트 이름이 인증서와 달라서 VERIFY_IDENTITY 대신 VERIFY_CA로 서버 인증서를 검증한다
MYSQL_PWD=$admin_password docker run --rm -i -e MYSQL_PWD \
  -v "$work_dir/rds-ca.pem:/rds-ca.pem:ro" \
  mysql:8.4.11 \
  mysql --host=host.docker.internal --port="$local_port" --user=admin \
  --ssl-mode=VERIFY_CA --ssl-ca=/rds-ca.pem --batch << SQL
-- 관리자 접속기록은 따로 둔 데이터베이스에 둔다. 앱 계정은 넣기·읽기만 해서 기록을 고치거나 지우지 못한다
-- (개인정보의 안전성 확보조치 기준 제8조 제3항). 보관 기간이 지난 기록은 마이그레이션 계정으로 지운다
CREATE DATABASE IF NOT EXISTS starlit_audit;

CREATE USER IF NOT EXISTS 'starlit_migration'@'%' IDENTIFIED BY '$migration_password';
ALTER USER 'starlit_migration'@'%' IDENTIFIED BY '$migration_password';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, DROP, INDEX, REFERENCES ON starlit_days.* TO 'starlit_migration'@'%';
GRANT SELECT, INSERT, DELETE, CREATE, ALTER, DROP, INDEX ON starlit_audit.* TO 'starlit_migration'@'%';

CREATE USER IF NOT EXISTS 'starlit_app'@'%' IDENTIFIED BY '$app_password';
ALTER USER 'starlit_app'@'%' IDENTIFIED BY '$app_password';
GRANT SELECT, INSERT, UPDATE, DELETE ON starlit_days.* TO 'starlit_app'@'%';
GRANT SELECT, INSERT ON starlit_audit.* TO 'starlit_app'@'%';

SHOW STATUS LIKE 'Ssl_version';
SHOW GRANTS FOR 'starlit_migration'@'%';
SHOW GRANTS FOR 'starlit_app'@'%';
SQL
