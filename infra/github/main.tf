# O papel que a esteira (.github/workflows/deploy.yaml) assume na conta Central, como nos outros produtos: sem chave guardada no GitHub.
# Só a main, pelo ambiente "prod", consegue assumir, e ele só alcança o que é do Painel. Aplicado à mão, com a conta de administrador:
#   terraform init -backend-config=../backend.hcl && AWS_PROFILE=central terraform apply
terraform {
  required_version = ">= 1.10"
  required_providers { aws = { source = "hashicorp/aws", version = "~> 6.20" } }
  backend "s3" {
    key          = "painel-github.tfstate"
    region       = "us-east-1"
    encrypt      = true
    use_lockfile = true
  }
}
provider "aws" {
  region = "sa-east-1"
  default_tags { tags = { projeto = "painel" } }
}

variable "bucket_do_estado" { type = string }

data "aws_caller_identity" "me" {}
data "aws_iam_openid_connect_provider" "github" { url = "https://token.actions.githubusercontent.com" }
data "aws_apigatewayv2_apis" "painel" { name = "painel" }

locals {
  conta  = data.aws_caller_identity.me.account_id
  regiao = "sa-east-1:${local.conta}"
  estado = "arn:aws:s3:::${var.bucket_do_estado}"
}

resource "aws_iam_role" "esteira" {
  name = "github-painel-prod"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "sts:AssumeRoleWithWebIdentity"
      Principal = { Federated = data.aws_iam_openid_connect_provider.github.arn }
      Condition = { StringEquals = {
        "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
        # com os números da organização e do repositório: renomear ou recriar com o mesmo nome não dá acesso
        "token.actions.githubusercontent.com:sub" = "repo:RootSpaceOrg@210458600/painel@1459016884:environment:prod"
      } }
    }]
  })
}

resource "aws_iam_role_policy" "esteira" {
  role = aws_iam_role.esteira.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      { Sid = "Estado", Effect = "Allow", Action = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"], Resource = ["${local.estado}/painel.tfstate", "${local.estado}/painel.tfstate.tflock"] },
      { Sid = "EstadoLista", Effect = "Allow", Action = "s3:ListBucket", Resource = local.estado, Condition = { StringLike = { "s3:prefix" = "painel.tfstate*" } } },
      { Sid = "Banco", Effect = "Allow", Action = "dynamodb:*", Resource = ["arn:aws:dynamodb:${local.regiao}:table/painel", "arn:aws:dynamodb:${local.regiao}:table/painel/*"] },
      { Sid = "NuncaApagarOBanco", Effect = "Deny", Action = "dynamodb:DeleteTable", Resource = "*" },
      { Sid = "Servidor", Effect = "Allow", Action = "lambda:*", Resource = "arn:aws:lambda:${local.regiao}:function:painel-*" },
      { Sid = "PapelDoServidor", Effect = "Allow", Resource = "arn:aws:iam::${local.conta}:role/painel-*", Action = [
        "iam:CreateRole", "iam:DeleteRole", "iam:GetRole", "iam:PassRole", "iam:TagRole", "iam:UntagRole", "iam:UpdateAssumeRolePolicy", "iam:PutRolePolicy", "iam:GetRolePolicy",
        "iam:DeleteRolePolicy", "iam:ListRolePolicies", "iam:ListAttachedRolePolicies", "iam:ListInstanceProfilesForRole",
      ] },
      { Sid = "Registros", Effect = "Allow", Action = "logs:*", Resource = ["arn:aws:logs:${local.regiao}:log-group:/aws/lambda/painel-*", "arn:aws:logs:${local.regiao}:log-group:/aws/lambda/painel-*:*"] },
      { Sid = "RegistrosLista", Effect = "Allow", Action = "logs:DescribeLogGroups", Resource = "*" },
      { Sid = "Endereco", Effect = "Allow", Action = "apigateway:*", Resource = flatten([for id in data.aws_apigatewayv2_apis.painel.ids : ["arn:aws:apigateway:sa-east-1::/apis/${id}", "arn:aws:apigateway:sa-east-1::/apis/${id}/*", "arn:aws:apigateway:sa-east-1::/tags/*"]]) },
    ]
  })
}

output "papel" { value = aws_iam_role.esteira.arn }
