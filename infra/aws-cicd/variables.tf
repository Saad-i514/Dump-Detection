variable "aws_region" {
  description = "AWS region for the RoadWatch CI/CD and application infrastructure"
  type        = string
  default     = "ap-southeast-1"
}

variable "vpc_id" {
  description = "Target VPC ID"
  type        = string
  default     = "vpc-0a50391056291766e"
}

variable "subnet_id" {
  description = "Target public subnet ID"
  type        = string
  default     = "subnet-05e0f71e05082c9ec"
}

variable "ami_id" {
  description = "Ubuntu 24.04 LTS AMI ID"
  type        = string
  default     = "ami-0e4f0eb7047bced24"
}

variable "key_name" {
  description = "EC2 key pair name"
  type        = string
  default     = "roadwatch-deploy-key"
}

variable "admin_cidr" {
  description = "Admin IP CIDR allowed to access SSH and Jenkins UI"
  type        = string
  default     = "154.192.12.59/32"
}

variable "jenkins_instance_type" {
  description = "EC2 instance type for Jenkins CI/CD server"
  type        = string
  default     = "t3.small"
}

variable "app_instance_type" {
  description = "EC2 instance type for Application server"
  type        = string
  default     = "t3.small"
}
