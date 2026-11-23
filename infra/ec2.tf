# api와 Caddy를 띄울 EC2 서버, 고정 공인 IP, 서버가 쓰는 AWS 권한

# Canonical이 올리는 Ubuntu 26.04 arm64 최신 이미지 ID (https://ubuntu.com/aws/docs/aws-how-to/instances/find-ubuntu-images/)
data "aws_ssm_parameter" "ubuntu" {
  name = "/aws/service/canonical/ubuntu/server/26.04/stable/current/arm64/hvm/ebs-gp3/ami-id"
}

# 탄력적 IP를 서버보다 먼저 네트워크 인터페이스에 붙여 둔다. 서버가 처음 켜질 때부터 이 주소로 나가서,
# 설치 스크립트가 내려받는 도중에 공인 IP가 바뀌지 않는다
resource "aws_network_interface" "api_server" {
  subnet_id       = aws_subnet.public.id
  security_groups = [aws_security_group.api_server.id]

  tags = {
    Name = "${local.name}-api-server"
  }
}

resource "aws_eip" "api_server" {
  domain            = "vpc"
  network_interface = aws_network_interface.api_server.id

  tags = {
    Name = "${local.name}-api-server"
  }
}

resource "aws_instance" "api_server" {
  ami                  = data.aws_ssm_parameter.ubuntu.insecure_value
  instance_type        = "t4g.micro"
  iam_instance_profile = aws_iam_instance_profile.api_server.name

  primary_network_interface {
    network_interface_id = aws_network_interface.api_server.id
  }

  # T4g는 기본이 unlimited라 CPU를 오래 많이 쓰면 추가 요금이 붙는다. standard는 크레딧이 떨어지면 느려질 뿐이다
  credit_specification {
    cpu_credits = "standard"
  }

  # 토큰을 받아야만 메타데이터(서버 역할의 임시 권한 포함)를 읽게 하고, 한 번 건너면 응답이 닿지 않게 해
  # Docker 컨테이너 안에서는 서버 역할의 권한을 받지 못하게 한다
  metadata_options {
    http_tokens                 = "required"
    http_put_response_hop_limit = 1
  }

  root_block_device {
    volume_type = "gp3"
    volume_size = 20
    encrypted   = true
  }

  # Canonical이 새 이미지를 올릴 때마다 서버를 다시 만들지 않는다. 바꿀 때는 terraform apply -replace로 한다
  lifecycle {
    ignore_changes = [ami]
  }

  tags = {
    Name = "${local.name}-api-server"
  }
}

data "aws_iam_policy_document" "ec2_assume_role" {
  statement {
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "api_server" {
  name               = "${local.name}-api-server"
  assume_role_policy = data.aws_iam_policy_document.ec2_assume_role.json
}

# Session Manager 접속과 Run Command(배포)를 받는다
resource "aws_iam_role_policy_attachment" "api_server_ssm" {
  role       = aws_iam_role.api_server.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

# 배포 때 api·관리자 화면·체험판 이미지를 받고, 앱·마이그레이션 계정 비밀번호를 읽어 서버의 .env를 쓴다.
# DB 마스터 비밀번호는 Secrets Manager에 있어 읽지 못한다(rds.tf)
data "aws_iam_policy_document" "api_server" {
  statement {
    actions   = ["ecr:GetAuthorizationToken"]
    resources = ["*"]
  }

  statement {
    actions = [
      "ecr:BatchGetImage",
      "ecr:GetDownloadUrlForLayer",
    ]
    resources = [
      aws_ecr_repository.api.arn,
      aws_ecr_repository.admin.arn,
      aws_ecr_repository.demo.arn,
    ]
  }

  # 위 AmazonSSMManagedInstanceCore가 이미 모든 매개변수의 GetParameter·GetParameters를 허용해서, 이 문장이 권한을
  # 두 매개변수로 좁히지는 않는다. 배포가 쓰는 권한을 적어 둔다
  statement {
    actions = ["ssm:GetParameters"]
    resources = [
      aws_ssm_parameter.db_app_password.arn,
      aws_ssm_parameter.db_migration_password.arn,
    ]
  }
}

resource "aws_iam_role_policy" "api_server" {
  name   = "${local.name}-api-server"
  role   = aws_iam_role.api_server.id
  policy = data.aws_iam_policy_document.api_server.json
}

resource "aws_iam_instance_profile" "api_server" {
  name = "${local.name}-api-server"
  role = aws_iam_role.api_server.name
}
