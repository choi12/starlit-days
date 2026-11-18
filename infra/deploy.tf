# GitHub Actions가 main에 합친 커밋을 배포할 때 받는 AWS 권한과, api 서버에서 돌릴 배포 문서

locals {
  # 2026-07-15 뒤에 만든 저장소는 OIDC 토큰의 sub에 소유자·저장소 ID가 들어간다
  # (https://docs.github.com/en/actions/reference/security/oidc)
  github_repository = "choi12@61074676/starlit-days@1455563223"

  # Caddy가 이 주소들의 인증서를 받는다. DNS 레코드는 dns.tf.
  # 관리자 주소는 패스키의 RP ID라 바꾸면 패스키를 다시 등록해야 한다
  domain       = "starlitdays.com"
  api_domain   = "api.${local.domain}"
  admin_domain = "admin.${local.domain}"
  # 앱 웹 체험판
  demo_domain = "demo.${local.domain}"
}

data "aws_region" "current" {}

resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
}

# main 브랜치에 push된 커밋의 워크플로만 이 역할을 받는다. PR에서 도는 워크플로의 sub는 …:pull_request라 받지 못한다
data "aws_iam_policy_document" "deploy_assume_role" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]

    principals {
      type        = "Federated"
      identifiers = [aws_iam_openid_connect_provider.github.arn]
    }

    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:sub"
      values   = ["repo:${local.github_repository}:ref:refs/heads/main"]
    }
  }
}

resource "aws_iam_role" "deploy" {
  name               = "${local.name}-deploy"
  assume_role_policy = data.aws_iam_policy_document.deploy_assume_role.json
}

data "aws_iam_policy_document" "deploy" {
  statement {
    actions   = ["ecr:GetAuthorizationToken"]
    resources = ["*"]
  }

  # 이미지 올리기(https://docs.aws.amazon.com/AmazonECR/latest/userguide/image-push-iam.html)와,
  # 다시 돌린 워크플로가 이미 올린 태그를 다시 올리지 않게 확인하기
  statement {
    actions = [
      "ecr:BatchCheckLayerAvailability",
      "ecr:BatchGetImage",
      "ecr:CompleteLayerUpload",
      "ecr:DescribeImages",
      "ecr:InitiateLayerUpload",
      "ecr:PutImage",
      "ecr:UploadLayerPart",
    ]
    resources = [
      aws_ecr_repository.api.arn,
      aws_ecr_repository.admin.arn,
      aws_ecr_repository.demo.arn,
    ]
  }

  # 배포 문서만 api 서버에 보낸다. AWS-RunShellScript 같은 문서를 허용하면 서버에서 아무 명령이나 root로 돌릴 수 있다
  statement {
    actions = ["ssm:SendCommand"]
    resources = [
      aws_ssm_document.deploy.arn,
      aws_instance.api_server.arn,
    ]
  }

  # 결과 조회는 리소스로 좁힐 수 없다
  statement {
    actions   = ["ssm:GetCommandInvocation"]
    resources = ["*"]
  }
}

resource "aws_iam_role_policy" "deploy" {
  name   = "${local.name}-deploy"
  role   = aws_iam_role.deploy.id
  policy = data.aws_iam_policy_document.deploy.json
}

locals {
  # 배포 문서가 서버에서 돌리는 셸 스크립트. 값과 compose 파일을 앞에 넣고 deploy/server-deploy.sh를 붙인다.
  # 이미지 태그는 문서 매개변수라서 allowedPattern으로 커밋 SHA만 받는다
  deploy_commands = concat(
    [
      "IMAGE_TAG='{{ imageTag }}'",
      "AWS_REGION='${data.aws_region.current.region}'",
      "ECR_REPOSITORY_URL='${aws_ecr_repository.api.repository_url}'",
      "ADMIN_ECR_REPOSITORY_URL='${aws_ecr_repository.admin.repository_url}'",
      "DEMO_ECR_REPOSITORY_URL='${aws_ecr_repository.demo.repository_url}'",
      "API_DOMAIN='${local.api_domain}'",
      "ADMIN_DOMAIN='${local.admin_domain}'",
      "DEMO_DOMAIN='${local.demo_domain}'",
      "DB_HOST='${aws_db_instance.main.address}'",
      "DB_NAME='${aws_db_instance.main.db_name}'",
      "APP_PASSWORD_PARAMETER='${aws_ssm_parameter.db_app_password.name}'",
      "MIGRATION_PASSWORD_PARAMETER='${aws_ssm_parameter.db_migration_password.name}'",
      "mkdir -p /opt/starlit-days",
      "cat > /opt/starlit-days/compose.yaml << 'EOF_COMPOSE'",
    ],
    split("\n", trimspace(file("${path.module}/../deploy/compose.yaml"))),
    ["EOF_COMPOSE", "cat > /opt/starlit-days/Caddyfile << 'EOF_CADDYFILE'"],
    split("\n", trimspace(file("${path.module}/../deploy/Caddyfile"))),
    ["EOF_CADDYFILE"],
    split("\n", trimspace(file("${path.module}/../deploy/server-deploy.sh"))),
  )
}

# deploy/의 파일을 고치면 terraform apply로 문서에 반영해야 다음 배포부터 서버에 쓰인다
resource "aws_ssm_document" "deploy" {
  name          = "${local.name}-deploy"
  document_type = "Command"

  content = jsonencode({
    schemaVersion = "2.2"
    description   = "Deploy the api, admin and demo images from ECR to the API server"
    parameters = {
      imageTag = {
        type           = "String"
        description    = "Commit SHA that tags the api, admin and demo images in ECR"
        allowedPattern = "^[0-9a-f]{40}$"
      }
    }
    mainSteps = [{
      action = "aws:runShellScript"
      name   = "deploy"
      inputs = {
        runCommand     = local.deploy_commands
        timeoutSeconds = 900
      }
    }]
  })
}
