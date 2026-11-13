# RDS for MySQL. 사설 서브넷에 두고, TLS 연결만 받고, 관리자 비밀번호는 RDS가 Secrets Manager에서 관리한다
resource "aws_db_subnet_group" "main" {
  name       = local.name
  subnet_ids = [for subnet in aws_subnet.private : subnet.id]
}

resource "aws_db_parameter_group" "mysql" {
  name   = "${local.name}-mysql84"
  family = "mysql8.4"

  # RDS for MySQL은 기본값이 OFF라 암호화하지 않은 연결도 받는다
  # (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/mysql-ssl-connections.require-ssl.html)
  parameter {
    name  = "require_secure_transport"
    value = "1"
  }
}

resource "aws_db_instance" "main" {
  identifier     = local.name
  engine         = "mysql"
  instance_class = "db.t4g.micro"

  # 로컬·CI의 mysql:8.4.11 이미지와 같은 버전으로 고정하고, 올릴 때는 셋을 같이 올린다
  engine_version             = "8.4.11"
  auto_minor_version_upgrade = false

  allocated_storage = 20
  storage_type      = "gp3"
  storage_encrypted = true

  db_name                     = "starlit_days"
  username                    = "admin"
  manage_master_user_password = true

  db_subnet_group_name   = aws_db_subnet_group.main.name
  vpc_security_group_ids = [aws_security_group.db.id]
  availability_zone      = local.primary_az
  parameter_group_name   = aws_db_parameter_group.mysql.name

  # 시간은 UTC다. 백업은 한국 시간 새벽 2시, 유지 보수는 월요일 새벽 3시
  # Free 플랜 계정은 보관 기간을 길게 잡으면 만들기가 거부된다(FreeTierRestrictionError)
  backup_retention_period = 1
  backup_window           = "17:00-17:30"
  maintenance_window      = "sun:18:00-sun:18:30"

  # 끝낼 때만 deletion_protection을 false로, skip_final_snapshot을 true로 바꿔 적용한 뒤 destroy한다
  deletion_protection       = true
  skip_final_snapshot       = false
  final_snapshot_identifier = "${local.name}-final"
  copy_tags_to_snapshot     = true
}
