resource "aws_security_group" "k3s" {
  name        = "${var.project_name}-k3s"
  description = "k3s server: website and admin SSH"
  #tls- taransport layer security  = encryption protocol that provides privacy, data integrity and authentication for communications over the Internet
  vpc_id = aws_vpc.main.id

  tags = {
    Name = "${var.project_name}-k3s"
  }
}

resource "aws_vpc_security_group_ingress_rule" "k3s_ssh" {
  #defines the k3s ssh rule for the network. access to this port is restricted to the admin_cidr defined in my_public_ip.tf.
  security_group_id = aws_security_group.k3s.id
  from_port         = 22
  to_port           = 22
  ip_protocol       = "tcp"
  cidr_ipv4         = local.admin_cidr
}

resource "aws_vpc_security_group_ingress_rule" "k3s_http" {
  #defines the k3s http rule for the network. This rule allows inbound HTTP traffic on port 80 from any source
  security_group_id = aws_security_group.k3s.id
  from_port         = 80
  to_port           = 80
  ip_protocol       = "tcp"
  cidr_ipv4         = "0.0.0.0/0"
}

resource "aws_vpc_security_group_egress_rule" "k3s_outbound" {
  #defines the k3s outbound rule for the network. This rule allows all outbound traffic from the k3s security group to any destination
  security_group_id = aws_security_group.k3s.id
  ip_protocol       = "-1"
  cidr_ipv4         = "0.0.0.0/0"

}

resource "aws_security_group" "jenkins" {
  name        = "${var.project_name}-jenkins"
  description = "jenkins server: k3s server and admin SSH"
  vpc_id      = aws_vpc.main.id

  tags = {
    Name = "${var.project_name}-jenkins"
  }
}

resource "aws_vpc_security_group_ingress_rule" "jenkins_ssh" {
  #defines the jenkins ssh rule for the network. access to this port is restricted to the admin_cidr defined in my_public_ip.tf.
  security_group_id = aws_security_group.jenkins.id
  from_port         = 22
  to_port           = 22
  ip_protocol       = "tcp"
  cidr_ipv4         = local.admin_cidr
}

resource "aws_vpc_security_group_ingress_rule" "jenkins_http" {
  #defines the jenkins http rule for the network. access to the jenkins server on port 8080 is restricted to the admin_cidr defined in my_public_ip.tf.
  security_group_id = aws_security_group.jenkins.id
  from_port         = 8080
  to_port           = 8080
  ip_protocol       = "tcp"
  cidr_ipv4         = local.admin_cidr
}

resource "aws_vpc_security_group_egress_rule" "jenkins_outbound" {
  #defines the jenkins outbound rule for the network. This rule allows all outbound traffic from the jenkins security group to any destination
  security_group_id = aws_security_group.jenkins.id
  ip_protocol       = "-1"
  cidr_ipv4         = "0.0.0.0/0" 
}