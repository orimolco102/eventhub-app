#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../infra/terraform"

echo "stoping jenkins"
id=$(terraform.exe output -raw jenkins_instance_id)
aws.exe ec2 stop-instances --instance-ids "$id"

echo "destroy k3s"
terraform.exe destroy -auto-approve -target=aws_instance.k3s

echo "checking that the servers are down"
aws.exe ec2 wait instance-stopped --instance-ids "$id"
aws.exe ec2 describe-instances --query "Reservations[].Instances[].[InstanceType,State.Name]" --output table

echo "all down."