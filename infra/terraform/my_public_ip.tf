data "http" "my_public_ip" {
  url = "https://checkip.amazonaws.com"

}

locals {
  admin_cidr = "${chomp(data.http.my_public_ip.response_body)}/32"
}


