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

variable "ssh_public_key_path" {
  description = "path to the ssh public key"
  type        = string
  default     = "~/.ssh/eventhub.pub"
}

variable "jenkins_instance_type" {
  description = "jenkins instance type"
  type        = string
  #testing if micro is enough for jenkins. if not, i will use t3.medium
  default = "t3.micro"
}

variable "k3s_instance_type" {
  description = "k3s instance type"
  type        = string
  #this type is large and costly
  default     = "m7i-flex.large"
}

variable "root_volume_size" {
  description = "the size of the volume"
  type        = number
  default     = 20
}

variable "root_block_type" {
  description = "the type of the volume"
  type        = string
  default     = "gp3"
}
