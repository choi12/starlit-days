# EC2 설치(Docker, AWS 명령 도구, 스왑 파일)를 State Manager로 돌린다
# 시작 스크립트(user data)로 하지 않는 이유: Graviton 서버에서 네트워크 카드가 cloud-init보다 늦게 준비되면
# cloud-init이 메타데이터를 못 읽어 시작 스크립트가 돌지 않는다(https://github.com/canonical/cloud-init/issues/6697).
# Systems Manager 에이전트는 이와 상관없이 등록되고, State Manager는 서버가 처음 등록될 때 연결을 돌린다.
resource "aws_ssm_document" "server_setup" {
  name          = "${local.name}-server-setup"
  document_type = "Command"

  content = jsonencode({
    schemaVersion = "2.2"
    description   = "Install Docker and the AWS CLI and add a swap file on the API server"
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "setup"
      inputs = {
        runCommand     = split("\n", trimspace(file("${path.module}/server-setup.sh")))
        timeoutSeconds = 1800
      }
    }]
  })
}

# Terraform 공급자 6.73은 AWS가 권하는 연결 전용 역할(AssociationDispatchAssumeRole)을 아직 받지 않아서
# Systems Manager의 서비스 연결 역할로 돈다
resource "aws_ssm_association" "server_setup" {
  name             = aws_ssm_document.server_setup.name
  association_name = "${local.name}-server-setup"

  targets {
    key    = "InstanceIds"
    values = [aws_instance.api_server.id]
  }
}
