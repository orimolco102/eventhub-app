variable "project_name" {
  description = "project name"
  type        = string
  default     = "eventhub-app"
}

variable "region" {
  description = "aws region"
  type        = string
  default     = "eu-central-1"
}

variable "vpc_range" {
  description = "vpc range"
  type        = string
  default     = "10.0.0.0/16"
}

variable "subnet_range" {
  description = "subnet range"
  type        = string
  default     = "10.0.1.0/24"
}
