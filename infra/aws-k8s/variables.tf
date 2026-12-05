variable "aws_region" {
  type    = string
  default = "ap-southeast-1"
}

variable "vpc_id" {
  type    = string
  default = "vpc-0a50391056291766e"
}

variable "subnet_id" {
  type    = string
  default = "subnet-05e0f71e05082c9ec"
}

variable "ami_id" {
  type    = string
  default = "ami-0e4f0eb7047bced24"
}

variable "key_name" {
  type    = string
  default = "roadwatch-deploy-key"
}

variable "admin_cidr" {
  type    = string
  default = "154.192.12.59/32"
}

variable "jenkins_sg_id" {
  type    = string
  default = "sg-0a38baa0107ef6ff1"
}

variable "k8s_cp_instance_type" {
  description = "Free-Tier eligible 2 vCPU / 8 GB RAM instance for single-node K8s + Monitoring"
  type        = string
  default     = "m7i-flex.large"
}

variable "worker_count" {
  description = "Phase 10 expansion: set to 2 to provision worker-1 and worker-2"
  type        = number
  default     = 0
}

variable "k8s_worker_instance_type" {
  description = "EC2 instance type for Phase 10 K8s worker nodes"
  type        = string
  default     = "c7i-flex.large"
}
