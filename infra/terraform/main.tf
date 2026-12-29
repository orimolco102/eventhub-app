resource "aws_vpc" "main" {
  tags = {
    Name = "${var.project_name}-vpc"
  }
  cidr_block = var.vpc_range
}

resource "aws_subnet" "main" {
  tags = {
    Name = "${var.project_name}-subnet"
  }
  vpc_id            = aws_vpc.main.id
  cidr_block        = var.subnet_range
  availability_zone = "${var.region}a"
}

resource "aws_internet_gateway" "main" {
  tags = {
    Name = "${var.project_name}-InternetGateway"
  }
  vpc_id = aws_vpc.main.id
}

resource "aws_route_table" "main" {
  tags = {
    Name = "${var.project_name}-RouteTable"
  }
  vpc_id = aws_vpc.main.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.main.id
  }
}

resource "aws_route_table_association" "main" {

  subnet_id      = aws_subnet.main.id
  route_table_id = aws_route_table.main.id
}

