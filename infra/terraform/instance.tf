resource "aws_key_pair" "ssh_key" {
  key_name   = "${var.project_name}-key"
  public_key = file(pathexpand(var.ssh_public_key_path))
}

data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"] # Canonical

  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"]
  }
}

resource "aws_instance" "jenkins" {
  ami                         = data.aws_ami.ubuntu.id
  instance_type               = var.jenkins_instance_type
  subnet_id                   = aws_subnet.main.id
  key_name                    = aws_key_pair.ssh_key.key_name
  associate_public_ip_address = true
  iam_instance_profile        = aws_iam_instance_profile.jenkins.name

  vpc_security_group_ids = [
    aws_security_group.jenkins.id,
  ]

  root_block_device {
    volume_size = var.root_volume_size
    volume_type = var.root_block_type
  }

  tags = {
    Name = "${var.project_name}-jenkins"
  }

  lifecycle {
    ignore_changes = [ami, associate_public_ip_address]
  }
}

resource "aws_instance" "k3s" {
  ami                         = data.aws_ami.ubuntu.id
  instance_type               = var.k3s_instance_type
  subnet_id                   = aws_subnet.main.id
  key_name                    = aws_key_pair.ssh_key.key_name
  associate_public_ip_address = true
  iam_instance_profile        = aws_iam_instance_profile.k3s.name

  metadata_options {
    http_tokens                 = "required"
    http_put_response_hop_limit = 2
  }

  vpc_security_group_ids = [
    aws_security_group.k3s.id,
  ]

  root_block_device {
    volume_size = var.root_volume_size
    volume_type = var.root_block_type
  }

  tags = {
    Name = "${var.project_name}-k3s"
  }
}

# creates the ECR in aws so i can have a repository.

resource "aws_ecr_repository" "eventhub-web" {
  name                 = "${var.project_name}-web"
  image_tag_mutability = "MUTABLE"
  force_delete         = true

}

resource "aws_ecr_repository" "eventhub-api" {
  name                 = "${var.project_name}-api"
  image_tag_mutability = "MUTABLE"
  force_delete         = true
}

resource "aws_ecr_repository" "eventhub-backup" {
  name                 = "${var.project_name}-backup"
  image_tag_mutability = "MUTABLE"
  force_delete         = true
}

locals {
  ecr_cleanup_policy = jsonencode({
    rules = [
      {
        rulePriority = 1
        description  = "Keep only the last 10 images"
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

resource "aws_ecr_lifecycle_policy" "web_cleanup_policy" {
  repository = aws_ecr_repository.eventhub-web.name
  policy     = local.ecr_cleanup_policy
}

resource "aws_ecr_lifecycle_policy" "api_cleanup_policy" {
  repository = aws_ecr_repository.eventhub-api.name
  policy     = local.ecr_cleanup_policy
}

resource "aws_ecr_lifecycle_policy" "backup_cleanup_policy" {
  repository = aws_ecr_repository.eventhub-backup.name
  policy     = local.ecr_cleanup_policy
}

#gives the hosts.ini to ansible so it can have the new ip every time i use terraform apply.

resource "local_file" "ansible_inventory" {
  filename        = "${path.module}/../ansible/inventory/hosts.ini"
  file_permission = "0644"

  content = <<-EOT
    [jenkins]
    ${aws_instance.jenkins.public_ip} ansible_user=ubuntu ansible_ssh_private_key_file=~/.ssh/eventhub

    [k3s]
    ${aws_instance.k3s.public_ip} ansible_user=ubuntu ansible_ssh_private_key_file=~/.ssh/eventhub

  EOT
}