# Fase 0: o que o Carlos tem de fazer (uma vez)

O código já está pronto. Faltam só as contas e as "chaves" que só tu podes criar. São 4 passos, cerca de 20 minutos.

## 1. Criar a chave da Cloudflare (token)

1. Entra em dash.cloudflare.com → ícone do perfil → **My Profile** → **API Tokens** → **Create Token**.
2. Escolhe o modelo **Edit Cloudflare Workers**.
3. Em *Account Resources* escolhe a tua conta; em *Zone Resources* escolhe **nutaveo.com**.
4. Acrescenta uma permissão: **Zone · DNS · Edit**.
5. Cria e **copia o token** (só aparece uma vez).
6. Copia também o **Account ID** (está na página inicial da conta, coluna da direita).

## 2. Guardar as chaves no GitHub

1. Em github.com/carloslopesapp-ia/nutaveo → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**.
2. Cria `CLOUDFLARE_API_TOKEN` com o token.
3. Cria `CLOUDFLARE_ACCOUNT_ID` com o Account ID.

Analogia: o token é a chave do armazém; o GitHub guarda-a num cofre e usa-a sozinho a cada publicação.

## 3. Limpar o DNS (se necessário)

Se já existirem registos DNS para `nutaveo.com`, `www`, `app`, `api`, `admin` ou `help` (ex.: de um alojamento antigo), apaga-os. A Cloudflare cria-os sozinha na primeira publicação.

## 4. Proteger o admin com Cloudflare Access

1. dash.cloudflare.com → **Zero Trust** (plano gratuito).
2. **Access** → **Applications** → **Add an application** → **Self-hosted**.
3. Domínio: `admin.nutaveo.com`. Política: **Allow** → *Emails* → o teu email.
4. Guardar. A partir daí, só entra quem receber o código no teu email.

## Como confirmar que funcionou

Depois de juntar o código ao ramo `main`, o GitHub publica tudo (separador **Actions**). Abre:

- https://nutaveo.com → página "em construção" com botão de instalar
- https://app.nutaveo.com → app com os 10 módulos "Em breve" e escolha de idioma
- https://api.nutaveo.com/health → `{"status":"ok", ...}`
- https://admin.nutaveo.com → pede o código enviado para o teu email
- https://help.nutaveo.com → página de ajuda

## Já agora, para a Fase 1 (próxima sessão)

- Criar conta em **neon.tech**, projeto `nutaveo`, região **AWS Europe Central 1 (Frankfurt)**.
- Na Cloudflare, ativar **R2** (pede cartão, mas tem uma camada gratuita generosa).
