output "ecr_repository_url" {
  description = "ECR repository URL for the api-platform image"
  value       = aws_ecr_repository.api_platform.repository_url
}

output "log_group_name" {
  description = "CloudWatch log group for application logs"
  value       = aws_cloudwatch_log_group.api_platform.name
}

output "artifacts_bucket" {
  description = "S3 bucket for build/load-test artifacts"
  value       = aws_s3_bucket.artifacts.id
}
