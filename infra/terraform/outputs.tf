output "jenkins_public_ip" {
  description = "the public ip to get into jenkins"
  value       = aws_instance.jenkins.public_ip
}

output "k3s_public_ip" {
  description = "the public ip to get into the server"
  value       = aws_instance.k3s.public_ip
}

output "jenkins_instance_id" {
  description = "the id of the jenkins server, used to stop and start it"
  value       = aws_instance.jenkins.id
}