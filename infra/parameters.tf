# 앱·마이그레이션 DB 계정 비밀번호. Terraform 상태·계획 파일에 남지 않게 임시 값을 쓰기 전용 인수로 넣는다
ephemeral "random_password" "db_app" {
  length  = 32
  special = false
}

ephemeral "random_password" "db_migration" {
  length  = 32
  special = false
}

# value_wo는 value_wo_version이 바뀔 때만 다시 쓴다. 비밀번호를 바꾸려면 버전을 올리고 DB 계정도 같이 바꾼다
resource "aws_ssm_parameter" "db_app_password" {
  name             = "/${local.name}/db/app-password"
  type             = "SecureString"
  value_wo         = ephemeral.random_password.db_app.result
  value_wo_version = 1
}

resource "aws_ssm_parameter" "db_migration_password" {
  name             = "/${local.name}/db/migration-password"
  type             = "SecureString"
  value_wo         = ephemeral.random_password.db_migration.result
  value_wo_version = 1
}
