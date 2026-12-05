data "aws_caller_identity" "current" {}

locals {
  account_id = data.aws_caller_identity.current.account_id
  github_webhook_cidrs = [
    "9.234.106.48/28",
    "9.234.98.160/28",
    "9.234.98.176/28",
    "140.82.112.0/20",
    "192.30.252.0/22",
    "185.199.108.0/22",
    "143.55.64.0/20",
  ]
  ecr_repos = toset(["roadwatch-backend", "roadwatch-frontend"])
}

# =============================================================================
# PHASE 3: AWS ECR Repositories + Lifecycle Policies
# =============================================================================

resource "aws_ecr_repository" "app" {
  for_each = local.ecr_repos

  name                 = each.value
  image_tag_mutability = "MUTABLE"

  image_scanning_configuration {
    scan_on_push = true
  }
}

resource "aws_ecr_lifecycle_policy" "app" {
  for_each   = local.ecr_repos
  repository = aws_ecr_repository.app[each.value].name

  policy = jsonencode({
    rules = [
      {
        rulePriority = 1
        description  = "Keep last 10 images"
        selection = {
          tagStatus   = "any"
          countType   = "imageCountMoreThan"
          countNumber = 10
        }
        action = {
          type = "expire"
        }
      }
    ]
  })
}

# =============================================================================
# PHASE 4: Least-Privilege IAM Roles & Instance Profiles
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

# --- Jenkins EC2 Role (ECR push/pull scoped to roadwatch-*) ---
resource "aws_iam_role" "jenkins" {
  name               = "roadwatch-jenkins-role"
  assume_role_policy = data.aws_iam_policy_document.ec2_assume_role.json
}

resource "aws_iam_role_policy" "jenkins_ecr" {
  name = "roadwatch-jenkins-ecr-push"
  role = aws_iam_role.jenkins.id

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
          "ecr:CompleteLayerUpload",
          "ecr:GetDownloadUrlForLayer",
          "ecr:InitiateLayerUpload",
          "ecr:PutImage",
          "ecr:UploadLayerPart",
          "ecr:BatchGetImage",
          "ecr:DescribeImages",
          "ecr:ListImages",
          "ecr:DescribeRepositories",
        ]
        Resource = "arn:aws:ecr:${var.aws_region}:${local.account_id}:repository/roadwatch-*"
      }
    ]
  })
}

resource "aws_iam_instance_profile" "jenkins" {
  name = "roadwatch-jenkins-profile"
  role = aws_iam_role.jenkins.name
}

# --- Application EC2 Role (ECR read-only scoped to roadwatch-*) ---
resource "aws_iam_role" "app" {
  name               = "roadwatch-app-role"
  assume_role_policy = data.aws_iam_policy_document.ec2_assume_role.json
}

resource "aws_iam_role_policy" "app_ecr" {
  name = "roadwatch-app-ecr-readonly"
  role = aws_iam_role.app.id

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

resource "aws_iam_instance_profile" "app" {
  name = "roadwatch-app-profile"
  role = aws_iam_role.app.name
}

# =============================================================================
# PHASE 4: Least-Privilege Security Groups
# =============================================================================

resource "aws_security_group" "jenkins" {
  name        = "roadwatch-jenkins-sg"
  description = "Jenkins CI/CD server SG (least privilege)"
  vpc_id      = var.vpc_id

  ingress {
    description = "SSH from admin IP"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = [var.admin_cidr]
  }

  ingress {
    description = "Jenkins UI from admin IP and GitHub webhook CIDRs"
    from_port   = 8080
    to_port     = 8080
    protocol    = "tcp"
    cidr_blocks = concat([var.admin_cidr], local.github_webhook_cidrs)
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_security_group" "app" {
  name        = "roadwatch-app-sg"
  description = "RoadWatch Application EC2 SG"
  vpc_id      = var.vpc_id

  ingress {
    description     = "SSH from Jenkins SG"
    from_port       = 22
    to_port         = 22
    protocol        = "tcp"
    security_groups = [aws_security_group.jenkins.id]
  }

  ingress {
    description = "SSH from admin IP"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = [var.admin_cidr]
  }

  ingress {
    description = "Public HTTP"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    description = "Public HTTPS"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

# =============================================================================
# PHASE 2: Two Separate EC2 Instances (Jenkins CI/CD + Application)
# =============================================================================

resource "aws_instance" "jenkins" {
  ami                         = var.ami_id
  instance_type               = var.jenkins_instance_type
  key_name                    = var.key_name
  subnet_id                   = var.subnet_id
  vpc_security_group_ids      = [aws_security_group.jenkins.id]
  associate_public_ip_address = true
  iam_instance_profile        = aws_iam_instance_profile.jenkins.name
  user_data                   = file("${path.module}/userdata-jenkins.sh")

  root_block_device {
    volume_size           = 30
    volume_type           = "gp3"
    delete_on_termination = true
  }

  tags = {
    Name    = "roadwatch-jenkins"
    Project = "RoadWatch"
    Role    = "ci-cd"
  }

  lifecycle {
    ignore_changes = [user_data]
  }
}

resource "aws_instance" "app" {
  ami                         = var.ami_id
  instance_type               = var.app_instance_type
  key_name                    = var.key_name
  subnet_id                   = var.subnet_id
  vpc_security_group_ids      = [aws_security_group.app.id]
  associate_public_ip_address = true
  iam_instance_profile        = aws_iam_instance_profile.app.name
  user_data                   = file("${path.module}/userdata-app.sh")

  root_block_device {
    volume_size           = 20
    volume_type           = "gp3"
    delete_on_termination = true
  }

  tags = {
    Name    = "roadwatch-app"
    Project = "RoadWatch"
    Role    = "application"
  }

  lifecycle {
    ignore_changes = [user_data]
  }
}
