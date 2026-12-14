terraform {
  required_version = ">= 1.5.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

# Container registry for the api-platform image (control-plane, gateway,
# worker and developer-portal all build from infrastructure/docker/Dockerfile).
resource "aws_ecr_repository" "api_platform" {
  name                 = var.project_name
  image_tag_mutability = "MUTABLE"

  image_scanning_configuration {
    scan_on_push = true
  }
}

# Placeholder networking for a future managed deployment (EKS/ECS + RDS).
# Intentionally minimal: wire vpc/subnet ids for your environment before apply.
resource "aws_cloudwatch_log_group" "api_platform" {
  name              = "/api-platform/${var.project_name}"
  retention_in_days = 30
}

resource "aws_s3_bucket" "artifacts" {
  bucket        = "${var.project_name}-artifacts-${data.aws_caller_identity.current.account_id}"
  force_destroy = false
}

data "aws_caller_identity" "current" {}
