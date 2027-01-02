# Painel

Dashboard para um monitor secundário (feito para 1366×768): relógio, música tocando, volume, tarefas,
metas diárias, agenda e sensores do PC, em abas com layout editável.

Tauri 2 (Rust) + Svelte 5. Dados locais em SQLite (`%APPDATA%\app.painel.desktop\painel.db`).

## Instalar

Baixe o `Painel_<versão>_x64-setup.exe` em **[Releases](https://github.com/RootSpaceOrg/painel/releases/latest)** e rode.
Depois de instalado, o Painel avisa no topo da tela quando sai versão nova (e há o botão em ⚙ → Atualizações).

## Usar

- **Clique no título de um widget** (ou no relógio) para expandir em tela cheia; `Esc` fecha.
- **Abas**: dock embaixo; `←`/`→` ou `1`–`9` trocam.
- **Editar layout**: lápis no dock → arraste os cards, redimensione pelo canto, `+ widget`, `+ aba`, renomeie a aba no próprio dock.
- **Academia** (aba própria): quanto falta hoje de calorias, proteína, carboidrato e gordura; a semana de segunda a domingo
  (cada dia pode ter a sua meta, a soma fecha a da semana); peso pela média da semana; refeições e metas. Para sincronizar com o
  celular e com o Claude, digite a frase de acesso em ⚙ → Academia. Sem internet funciona igual e envia depois.
- **Peso** (aba própria): um gráfico por widget, a linha com uma pesagem por dia e as barras com a média de cada semana.
- **Engrenagem**: monitor/tela cheia, wallpaper, escurecer/desfoque, agendas ICS, Spotify.
- Fechar a janela só esconde. Sair: ícone na bandeja.

### Academia no celular e por voz
Um banco só, três portas: este painel, o app Android e um conector (MCP) para o Claude.
- **App**: no Android, abra `<endereço do servidor>/app`, digite a frase, instale e adicione os widgets: Hoje, Semana, Peso por dia e Peso por semana; Entradas e saídas, Fatura, Faturas pagas, Gastos (meu, tudo, outras pessoas), Futuros; Investimentos: crescimento, renda por mês e por categoria. Versão nova: o próprio app avisa ao abrir e instala em **Atualizar**. O desfoque dos widgets é opcional e pede duas permissões (fotos e todos os arquivos), só para ler o papel de parede.
- **Claude**: Configurações → Conectores → adicionar conector personalizado com `<endereço do servidor>/mcp`; autorize com a frase.
  Depois é só falar: "comi três ovos e 15 g de requeijão light no café", "pesei 86,4", "deixa 600 calorias a mais na sexta".

### Finanças
Extrato, faturas e investimentos do Itaú, lidos pela [Pluggy](https://pluggy.ai) (Open Finance) no servidor. Painel, app, widgets da tela inicial e Claude mostram o mesmo número.
Só leitura: nada aqui paga, transfere, compra ou vende.

- **Ver num aparelho**: no app, em Minha conta; no painel, em ⚙ → Finanças. Pede a frase de novo, porque a chave da dieta não abre o extrato.
- **Ver no Claude**: desconecte e conecte o Painel nos conectores e, na página da frase, marque *Ver também minhas finanças*.
- **Tirar o acesso**: no app, Aparência → *Quem vê suas finanças*. Vale na hora, um aparelho por vez.
- **Gastos em três modos**: *Meu* (só a sua parte), *Tudo* (bate com o banco) e *Outras pessoas* (quem te deve). No celular, um controle só, no topo de Minha conta, vale para tudo. Toque em uma categoria para ver as transações contadas ali; toque em uma transação para abrir a janela dela.
- **Futuros**: o dinheiro que já se sabe que vai entrar (o que te devem) e sair (faturas, parcelas e Pix agendado), mês a mês. O que sai mostra a sua parte e a das outras pessoas. Na janela da compra, ou pelo Claude, diga em que mês e em quantas vezes cada pessoa paga. Quem adianta quita primeiro o mês mais próximo; o que não tem data fica à parte.
- **Compra de outra pessoa ou dividida**: toque nela e diga de quem é, em reais ou em porcentagem (ou conte ao Claude). Vale para todas as parcelas. Quando o Pix voltar, *Outras pessoas* sugere a ligação.
- **Investimentos**: *Crescimento* (o total dia a dia, separando o que foi preço do que foi dinheiro novo), *Renda por mês* (dividendos, JCP e rendimentos que caíram na conta), *De onde vem a renda* (por investimento), *Por categoria*, *Carteira* (toque em um para ver os detalhes e o que ele já pagou), *Aplicações e resgates* e *Vencimentos*. O banco só diz o preço de compra da renda fixa: nos outros, o ganho é contado desde o primeiro dia em que o servidor guardou cada ativo.
- **Ícones**: lojas conhecidas mostram o ícone do próprio site, baixado uma vez pelo servidor e guardado; as outras mostram o da categoria. Investimentos usam o da empresa, da gestora ou do emissor, pelo código da B3, ou o do tipo. Peça ao Claude para guardar o de uma loja que se repete.
- **Visual**: por dentro do app do celular, fundo preto e cartões (`.dentro`, em `app/src/app.css`). O computador, com as janelas que abrem, e os widgets da tela inicial são de vidro. A letra é a Sora (licença OFL, em `app/src/fontes`), e os temas de Aparência pintam os gráficos.
- **Tela inicial**: os valores começam escondidos; o olho no widget mostra e esconde.

**Ligar o banco (uma vez)**: a chave da Pluggy mora só no Parameter Store da AWS, nunca neste repositório nem nos segredos do GitHub.
No Console da AWS, região São Paulo: Systems Manager → Parameter Store → Create parameter, com nome `/painel/pluggy`, tipo **SecureString** e valor
`{"clientId": "…", "clientSecret": "…", "itemIds": ["…"]}`. Os três vêm do Meu Pluggy, em *Acesso via API*. Em até um minuto o app passa a oferecer *Ler o banco agora*.
Depois o servidor lê sozinho: o celular pergunta a cada 15 minutos e, se passou de 6 horas, ele busca na Pluggy, que lê o banco cerca de uma vez por dia.

### Agendas Google (várias contas)
Google Agenda → Configurações → a agenda → *Endereço secreto no formato iCal*. Cole um link por agenda.
Só leitura; eventos locais são criados no próprio painel.

### Spotify (opcional)
Sem configurar, o widget controla qualquer player do Windows (Spotify, YouTube no navegador…).
Para fila/playlists/curtir/dispositivos: crie um app em developer.spotify.com com redirect
`http://127.0.0.1:43821/callback`, cole o Client ID nas configurações e conecte.

## Desenvolver

Requisitos: Rust (rustup), Node, MSVC Build Tools, WebView2 (já vem no Windows 11).

```bash
cd app
npm i
npm run tauri dev     # app com hot reload
npm run tauri build   # instalador em src-tauri/target/release/bundle/nsis/
npm run check         # tipos da UI
node scripts/util.check.ts                # streak/recorrência
node scripts/fit.check.ts                 # cálculos da Academia
cd src-tauri && cargo test                # parser ICS
```

### Servidor e app Android

- `server/`: Lambda com a API de sincronização e o conector. `npm run dev` sobe local, em memória (porta 8787, frase "teste", finanças inventadas); `npm test`. Finanças em `src/financas/`: teste só com dado inventado.
- `infra/`: Terraform (API Gateway + Lambda + DynamoDB). Primeira vez: `terraform init -backend-config=backend.hcl` (o arquivo, fora do git, só diz o `bucket` do estado). `node segredos.mjs` cria a frase e as chaves em `segredos/` (fora do git; guarde uma cópia).
- `app/.env.local`: `VITE_API=<endereço do servidor>`. Sem ele, o painel e o app são montados sem sincronização.
- `android/`: Java puro, sem Gradle; precisa de JDK 21 e do SDK do Android (platform 36, build-tools 36).

**Quem publica é a esteira**: entrou na `main`, o workflow Deploy testa, monta o app e aplica tudo na conta AWS, com o papel de `infra/github`. Suba a versão em `app/package.json` (é por ela que o app do celular sabe que há atualização) no mesmo PR. À mão, só se a esteira estiver fora do ar (o servidor carrega o APK dentro dele, então a ordem importa):

```bash
cd app && npm run build:celular && node ../android/build.mjs
cd ../server && npm run build
cd ../infra && AWS_PROFILE=central terraform apply
node ../server/scripts/prova.mjs   # testa o servidor publicado com dados de 2001 e limpa
```

O keystore em `segredos/` assina o app: sem ele, uma versão nova só entra desinstalando a antiga.

### Publicar uma versão

`main` recebe PR de `develop`. Para lançar: suba a versão em `app/package.json` (`npm version X.Y.Z --no-git-tag-version`)
no PR e faça o merge em `main`. O workflow Release vê a versão nova, testa, gera o instalador e publica (~4 min; ~9 min quando
muda dependência ou o compilador, porque o cache se refaz). Os Painéis instalados passam a oferecer a atualização.
Sem a esteira: com `main` atualizada nesta máquina, `cd app && npm run release`.

- `src/lib/api.ts`: contrato UI ↔ Rust (todo comando/evento).
- `src/widgets/`: um arquivo por widget + `registry.ts`. Novo widget = componente com prop `expanded` + uma linha no registro.
- `src-tauri/src/`: um módulo por área (db, agenda, media, sys, audio, window, spotify).
