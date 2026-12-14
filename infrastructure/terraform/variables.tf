variable "aws_region" {
  description = "AWS region for the API platform infrastructure"
  type        = string
  default     = "us-east-1"
}

variable "project_name" {
  description = "Name applied to created resources"
  type        = string
  default     = "api-platform"
}

variable "environment" {
  description = "Deployment environment (dev, staging, production)"
  type        = string
  default     = "dev"

  validation {
    condition     = contains(["dev", "staging", "production"], var.environment)
    error_message = "environment must be dev, staging, or production."
  }
}
