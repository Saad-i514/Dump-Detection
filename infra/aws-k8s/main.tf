data "aws_caller_identity" "current" {}

locals {
  account_id = data.aws_caller_identity.current.account_id
}

# =============================================================================
# IAM Role & Instance Profile for Kubernetes Nodes (ECR read-only, zero static keys)
# =============================================================================

data "aws_iam_policy_document" "ec2_assume_role" {
  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "k8s" {
  name               = "roadwatch-k8s-role"
  assume_role_policy = data.aws_iam_policy_document.ec2_assume_role.json
}

resource "aws_iam_role_policy" "k8s_ecr_readonly" {
  name = "roadwatch-k8s-ecr-readonly"
  role = aws_iam_role.k8s.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["ecr:GetAuthorizationToken"]
        Resource = "*"
      },
      {
        Effect = "Allow"
        Action = [
          "ecr:BatchCheckLayerAvailability",
          "ecr:GetDownloadUrlForLayer",
          "ecr:BatchGetImage",
          "ecr:DescribeImages",
        ]
        Resource = "arn:aws:ecr:${var.aws_region}:${local.account_id}:repository/roadwatch-*"
      }
    ]
  })
}

resource "aws_iam_instance_profile" "k8s" {
  name = "roadwatch-k8s-profile"
  role = aws_iam_role.k8s.name
}

# =============================================================================
# Security Group for Kubernetes Cluster (Least Privilege, API 6443 NOT public)
# =============================================================================

resource "aws_security_group" "k8s" {
  name        = "roadwatch-k8s-sg"
  description = "Self-managed Kubernetes cluster SG (least privilege)"
  vpc_id      = var.vpc_id

  ingress {
    description = "SSH from admin IP"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = [var.admin_cidr]
  }

  ingress {
    description     = "SSH from Jenkins SG"
    from_port       = 22
    to_port         = 22
    protocol        = "tcp"
    security_groups = [var.jenkins_sg_id]
  }

  ingress {
    description     = "Kubernetes API (6443) from Jenkins SG only (private VPC)"
    from_port       = 6443
    to_port         = 6443
    protocol        = "tcp"
    security_groups = [var.jenkins_sg_id]
  }

  ingress {
    description = "Kubernetes API (6443) from admin IP"
    from_port   = 6443
    to_port     = 6443
    protocol    = "tcp"
    cidr_blocks = [var.admin_cidr]
  }

  ingress {
    description = "Public HTTP (Ingress-NGINX)"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    description = "Public HTTPS (Ingress-NGINX)"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    description = "Intra-cluster node communication (control plane + future workers)"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    self        = true
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name    = "roadwatch-k8s-sg"
    Project = "RoadWatch"
  }
}

# Allow Prometheus on K8s node to scrape Jenkins Node Exporter (9100) & Jenkins /prometheus (8080) over private VPC
resource "aws_security_group_rule" "jenkins_node_exporter_from_k8s" {
  type                     = "ingress"
  from_port                = 9100
  to_port                  = 9100
  protocol                 = "tcp"
  security_group_id        = var.jenkins_sg_id
  source_security_group_id = aws_security_group.k8s.id
  description              = "Node Exporter scrape from Kubernetes Prometheus"
}

resource "aws_security_group_rule" "jenkins_metrics_from_k8s" {
  type                     = "ingress"
  from_port                = 8080
  to_port                  = 8080
  protocol                 = "tcp"
  security_group_id        = var.jenkins_sg_id
  source_security_group_id = aws_security_group.k8s.id
  description              = "Jenkins /prometheus scrape from Kubernetes Prometheus"
}

# =============================================================================
# EC2 Instance: Kubernetes Control Plane (Single-Node initially, expandable)
# =============================================================================

resource "aws_instance" "k8s_cp" {
  ami                         = var.ami_id
  instance_type               = var.k8s_cp_instance_type
  key_name                    = var.key_name
  subnet_id                   = var.subnet_id
  vpc_security_group_ids      = [aws_security_group.k8s.id]
  associate_public_ip_address = true
  iam_instance_profile        = aws_iam_instance_profile.k8s.name
  user_data                   = file("${path.module}/userdata-k8s-cp.sh")

  root_block_device {
    volume_size           = 40
    volume_type           = "gp3"
    delete_on_termination = true
  }

  tags = {
    Name    = "roadwatch-k8s-cp"
    Project = "RoadWatch"
    Role    = "kubernetes-control-plane"
  }

  lifecycle {
    ignore_changes = [user_data]
  }
}

# =============================================================================
# Phase 10 Expansion: Kubernetes Worker Nodes (worker_count = 2)
# =============================================================================

resource "aws_instance" "k8s_workers" {
  count                       = var.worker_count
  ami                         = var.ami_id
  instance_type               = var.k8s_worker_instance_type
  key_name                    = var.key_name
  subnet_id                   = var.subnet_id
  vpc_security_group_ids      = [aws_security_group.k8s.id]
  associate_public_ip_address = true
  iam_instance_profile        = aws_iam_instance_profile.k8s.name
  user_data                   = file("${path.module}/userdata-k8s-worker.sh")

  root_block_device {
    volume_size           = 30
    volume_type           = "gp3"
    delete_on_termination = true
  }

  tags = {
    Name    = "roadwatch-k8s-worker-${count.index + 1}"
    Project = "RoadWatch"
    Role    = "kubernetes-worker"
  }

  lifecycle {
    ignore_changes = [user_data]
  }
}

# =============================================================================
# HTTPS Edge Endpoint: AWS CloudFront Distribution (*.cloudfront.net)
# =============================================================================

resource "aws_cloudfront_distribution" "roadwatch" {
  enabled         = true
  is_ipv6_enabled = true
  comment         = "RoadWatch Kubernetes App & Grafana HTTPS CloudFront Distribution"
  price_class     = "PriceClass_200"

  origin {
    domain_name = aws_instance.k8s_workers[0].public_dns
    origin_id   = "roadwatch-k8s-worker-1"

    custom_origin_config {
      http_port                = 80
      https_port               = 443
      origin_protocol_policy   = "http-only"
      origin_ssl_protocols     = ["TLSv1.2"]
      origin_read_timeout      = 60
      origin_keepalive_timeout = 60
    }
  }

  default_cache_behavior {
    target_origin_id       = "roadwatch-k8s-worker-1"
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT"]
    cached_methods         = ["GET", "HEAD"]
    compress               = true

    # AWS Managed Policies: CachingDisabled + AllViewer (forwards Authorization, cookies, query strings)
    cache_policy_id          = "4135ea2d-6df8-44a3-9df3-4b5a84be39ad"
    origin_request_policy_id = "216adef6-5c7f-47e4-b989-5492eafa07d3"
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }

  tags = {
    Name    = "roadwatch-cloudfront"
    Project = "RoadWatch"
  }
}
