#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../infra/terraform"

echo "starting jenkins"
id=$(terraform.exe output -raw jenkins_instance_id)
aws.exe ec2 start-instances --instance-ids "$id"
aws.exe ec2 wait instance-running --instance-ids "$id"

echo "creating k3s and updating Ips"
terraform.exe apply -auto-approve

echo "configurating the servers"
cd ../ansible
export ANSIBLE_CONFIG="$PWD/ansible.cfg"
ansible all -m wait_for_connection -a "timeout=180"
ansible-playbook playbook.yml

echo "jenkins and k3s are ready"