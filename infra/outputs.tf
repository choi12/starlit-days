# 배포와 DB 계정 스크립트가 읽는 값
output "api_server_instance_id" {
  value = aws_instance.api_server.id
}

output "api_server_public_ip" {
  value = aws_eip.api_server.public_ip
}

output "db_address" {
  value = aws_db_instance.main.address
}

output "db_admin_secret_arn" {
  value = aws_db_instance.main.master_user_secret[0].secret_arn
}

output "ecr_repository_url" {
  value = aws_ecr_repository.api.repository_url
}

# GitHub 저장소 변수 AWS_DEPLOY_ROLE_ARN에 넣는다
output "deploy_role_arn" {
  value = aws_iam_role.deploy.arn
}
