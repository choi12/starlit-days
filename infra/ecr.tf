# api Docker 이미지 저장소. 태그는 커밋마다 새로 붙이고 덮어쓰지 못하게 한다
resource "aws_ecr_repository" "api" {
  name                 = "${local.name}-api"
  image_tag_mutability = "IMMUTABLE"

  # 기본 스캔은 추가 요금이 없다
  image_scanning_configuration {
    scan_on_push = true
  }
}

# 되돌리기에 쓸 최근 이미지 10개만 남기고 지운다(저장 용량에 요금이 붙는다)
resource "aws_ecr_lifecycle_policy" "api" {
  repository = aws_ecr_repository.api.name

  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Keep the 10 most recent images"
      selection = {
        tagStatus   = "any"
        countType   = "imageCountMoreThan"
        countNumber = 10
      }
      action = {
        type = "expire"
      }
    }]
  })
}
