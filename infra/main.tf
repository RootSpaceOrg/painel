# Servidor do Painel (banco único + conector MCP). Conta AWS "Central", São Paulo. Um ambiente só: é pessoal.
# Quem aplica é a esteira, a cada entrada na main (.github/workflows/deploy.yaml). À mão: README.
terraform {
  required_version = ">= 1.10"
  required_providers {
    aws     = { source = "hashicorp/aws", version = "~> 6.20" }
    archive = { source = "hashicorp/archive", version = "~> 2.7" }
  }
  backend "s3" {
    key          = "painel.tfstate"
    region       = "us-east-1"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region = "sa-east-1"
  default_tags { tags = { projeto = "painel" } }
}

# segredos.auto.tfvars.json, fora do git
variable "segredo" {
  type      = string
  sensitive = true
}
variable "frase" {
  type        = string
  sensitive   = true
  description = "sal:scrypt da frase de acesso (a frase em si não vem para cá)"
}

resource "aws_dynamodb_table" "main" {
  name                        = "painel"
  billing_mode                = "PAY_PER_REQUEST"
  hash_key                    = "pk"
  range_key                   = "sk"
  deletion_protection_enabled = true
  attribute {
    name = "pk"
    type = "S"
  }
  attribute {
    name = "sk"
    type = "S"
  }
  attribute {
    name = "rev"
    type = "N"
  }
  local_secondary_index {
    name            = "rev"
    range_key       = "rev"
    projection_type = "ALL"
  }
  ttl {
    attribute_name = "ttl"
    enabled        = true
  }
  point_in_time_recovery { enabled = true }
}

resource "aws_iam_role" "fn" {
  name = "painel-servidor"
  assume_role_policy = jsonencode({
    Version   = "2012-10-17"
    Statement = [{ Effect = "Allow", Principal = { Service = "lambda.amazonaws.com" }, Action = "sts:AssumeRole" }]
  })
}
resource "aws_iam_role_policy" "fn" {
  role = aws_iam_role.fn.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      { Effect = "Allow", Action = ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:Query"], Resource = [aws_dynamodb_table.main.arn, "${aws_dynamodb_table.main.arn}/index/rev"] },
      # finanças: apagar só nas partições delas; a chave da Pluggy é lida do Parameter Store, onde o dono a pôs à mão (README)
      { Effect = "Allow", Action = ["dynamodb:BatchWriteItem", "dynamodb:DeleteItem"], Resource = aws_dynamodb_table.main.arn, Condition = { "ForAllValues:StringEquals" = { "dynamodb:LeadingKeys" = ["financas", "financas-acesso"] } } },
      { Effect = "Allow", Action = "ssm:GetParameter", Resource = "arn:aws:ssm:sa-east-1:${split(":", aws_dynamodb_table.main.arn)[4]}:parameter/painel/pluggy" },
      { Effect = "Allow", Action = ["logs:CreateLogStream", "logs:PutLogEvents"], Resource = "${aws_cloudwatch_log_group.fn.arn}:*" },
    ]
  })
}
resource "aws_cloudwatch_log_group" "fn" {
  name              = "/aws/lambda/painel-servidor"
  retention_in_days = 14
}

data "archive_file" "fn" {
  type        = "zip"
  source_dir  = "${path.module}/../server/dist"
  output_path = "${path.module}/build/servidor.zip"
}
resource "aws_lambda_function" "fn" {
  function_name    = "painel-servidor"
  role             = aws_iam_role.fn.arn
  runtime          = "nodejs24.x"
  architectures    = ["arm64"]
  handler          = "index.handler"
  filename         = data.archive_file.fn.output_path
  source_code_hash = data.archive_file.fn.output_base64sha256
  memory_size      = 512
  timeout          = 29 # a leitura do banco demora mais; o API Gateway desiste em 30
  environment {
    variables = { TABELA = aws_dynamodb_table.main.name, SEGREDO = var.segredo, FRASE = var.frase }
  }
  depends_on = [aws_cloudwatch_log_group.fn]
}

resource "aws_apigatewayv2_api" "http" {
  name          = "painel"
  protocol_type = "HTTP"
}
resource "aws_apigatewayv2_integration" "fn" {
  api_id                 = aws_apigatewayv2_api.http.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.fn.invoke_arn
  payload_format_version = "2.0"
}
resource "aws_apigatewayv2_route" "all" {
  api_id    = aws_apigatewayv2_api.http.id
  route_key = "$default"
  target    = "integrations/${aws_apigatewayv2_integration.fn.id}"
}
resource "aws_apigatewayv2_stage" "main" {
  api_id      = aws_apigatewayv2_api.http.id
  name        = "$default"
  auto_deploy = true
  # é uma pessoa só: o limite segura a conta se alguém martelar o endereço
  default_route_settings {
    throttling_rate_limit  = 15
    throttling_burst_limit = 40
  }
}
resource "aws_lambda_permission" "api" {
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.fn.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.http.execution_arn}/*"
}

output "url" { value = aws_apigatewayv2_api.http.api_endpoint }
