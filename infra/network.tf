# VPC와 서브넷, 보안 그룹. EC2는 공개 서브넷에, RDS는 인터넷으로 가는 경로가 없는 사설 서브넷에 둔다
resource "aws_vpc" "main" {
  cidr_block = "10.0.0.0/16"

  tags = {
    Name = local.name
  }
}

# VPC마다 생기는 기본 보안 그룹은 모든 규칙을 비워 아무 리소스도 쓰지 못하게 한다
resource "aws_default_security_group" "default" {
  vpc_id = aws_vpc.main.id
}

resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id

  tags = {
    Name = local.name
  }
}

resource "aws_subnet" "public" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.0.0/24"
  availability_zone = local.primary_az

  tags = {
    Name = "${local.name}-public"
  }
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.main.id
  }

  tags = {
    Name = "${local.name}-public"
  }
}

resource "aws_route_table_association" "public" {
  subnet_id      = aws_subnet.public.id
  route_table_id = aws_route_table.public.id
}

# RDS 서브넷 그룹은 가용 영역 둘 이상이 필요하다. 경로표를 따로 붙이지 않아 VPC 안 경로만 있는 기본 경로표를 쓴다
resource "aws_subnet" "private" {
  for_each = {
    "ap-northeast-2a" = "10.0.10.0/24"
    "ap-northeast-2c" = "10.0.11.0/24"
  }

  vpc_id            = aws_vpc.main.id
  cidr_block        = each.value
  availability_zone = each.key

  tags = {
    Name = "${local.name}-private-${each.key}"
  }
}

resource "aws_security_group" "api_server" {
  name        = "${local.name}-api-server"
  description = "Caddy HTTP/HTTPS in, all out"
  vpc_id      = aws_vpc.main.id
}

# Caddy가 80(HTTPS로 넘기기, 인증서 발급 확인), 443(TCP), 443(UDP, HTTP/3)을 받는다. 22번은 열지 않고 Session Manager로 접속한다
resource "aws_vpc_security_group_ingress_rule" "api_server" {
  for_each = {
    http  = { protocol = "tcp", port = 80 }
    https = { protocol = "tcp", port = 443 }
    http3 = { protocol = "udp", port = 443 }
  }

  security_group_id = aws_security_group.api_server.id
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = each.value.protocol
  from_port         = each.value.port
  to_port           = each.value.port
}

resource "aws_vpc_security_group_egress_rule" "api_server" {
  security_group_id = aws_security_group.api_server.id
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "-1"
}

resource "aws_security_group" "db" {
  name        = "${local.name}-db"
  description = "MySQL from the API server only"
  vpc_id      = aws_vpc.main.id
}

resource "aws_vpc_security_group_ingress_rule" "db_from_api_server" {
  security_group_id            = aws_security_group.db.id
  referenced_security_group_id = aws_security_group.api_server.id
  ip_protocol                  = "tcp"
  from_port                    = 3306
  to_port                      = 3306
}
