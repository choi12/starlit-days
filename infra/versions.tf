# Terraform·공급자 버전, 상태 파일을 둘 S3 백엔드(버킷은 bootstrap/이 만든다), 공통 값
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
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 5.29"
    }
  }

  backend "s3" {
    bucket       = "starlit-days-tfstate-34fe38bb"
    key          = "main.tfstate"
    region       = "ap-northeast-2"
    use_lockfile = true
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

locals {
  name = "starlit-days"

  # EC2와 RDS를 같은 가용 영역에 두어 둘 사이 전송 요금(가용 영역을 건너면 GB당)이 붙지 않게 한다
  primary_az = "ap-northeast-2a"
}
