# infra/의 Terraform 상태 파일을 담을 S3 버킷을 만든다. 이 폴더의 상태 파일은 로컬에만 두고 git에 올리지 않는다
terraform {
  required_version = "~> 1.17"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.73"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.9"
    }
  }
}

provider "aws" {
  region = "ap-northeast-2"

  default_tags {
    tags = {
      Project   = "starlit-days"
      ManagedBy = "terraform"
    }
  }
}

# 버킷 이름은 모든 AWS 계정을 통틀어 하나뿐이어야 해서 무작위 꼬리를 붙인다
resource "random_id" "state_bucket" {
  byte_length = 4
}

resource "aws_s3_bucket" "state" {
  bucket = "starlit-days-tfstate-${random_id.state_bucket.hex}"

  # 버전 관리를 켠 버킷은 옛 버전이 남아 있으면 지워지지 않는다. 끝낼 때 destroy가 옛 버전까지 지우게 한다
  force_destroy = true

  # 끝낼 때(infra/를 모두 지운 뒤)만 이 줄을 빼고 destroy한다
  lifecycle {
    prevent_destroy = true
  }
}

# 상태 파일을 잘못 덮어쓰거나 지웠을 때 옛 버전으로 되살린다
resource "aws_s3_bucket_versioning" "state" {
  bucket = aws_s3_bucket.state.id

  versioning_configuration {
    status = "Enabled"
  }
}

# 새 버킷은 기본으로 공개되지 않지만, 정책으로 공개하는 길까지 막는다
resource "aws_s3_bucket_public_access_block" "state" {
  bucket = aws_s3_bucket.state.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

output "state_bucket" {
  value = aws_s3_bucket.state.bucket
}
