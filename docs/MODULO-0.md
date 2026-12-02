# Módulo 0: Login, perfil e RGPD

## O que ficou feito

- **Login** (Better Auth dentro da API): criar conta, confirmar email, entrar, sair, recuperar palavra-passe.
- **Consentimentos** separados: Termos e Privacidade (obrigatório, 16+), dados de saúde (opcional), novidades (opcional). Cada mudança fica registada com data e versão.
- **Perfil** em 3 passos: sobre ti, o teu corpo, a tua saúde (condições e os 14 alergénios da UE).
- **Dados de saúde cifrados** (AES-256-GCM). Retirar o consentimento apaga-os logo.
- **A minha conta**: descarregar os meus dados (JSON) e apagar a conta (apaga tudo em cascata).
- Tudo nos 5 idiomas, incluindo os emails.
- 8 testes automáticos (`pnpm -r test`), que também correm no GitHub em cada PR.

Analogia: a API é a receção de um hotel. O Better Auth é o rececionista que confirma quem és e te dá a pulseira (cookie). O cofre do quarto (dados de saúde) tem uma segunda chave que só a receção guarda (HEALTH_DATA_KEY).

## O que o Carlos tem de fazer (uma vez, ~20 minutos)

### 1. Ativar o envio de emails da Cloudflare
1. dash.cloudflare.com → procura **Email Service** no menu (secção Compute / Workers).
2. **Email Sending** → **Onboard domain** → escolhe `nutaveo.com`.
3. Aceita os registos DNS que a Cloudflare propõe (SPF e DKIM). São eles que impedem os emails de ir para o spam.

### 2. Gerar duas chaves no Mac
Abre o Terminal e corre duas vezes:
```bash
openssl rand -base64 32
```
- A primeira é o `BETTER_AUTH_SECRET` (assina as sessões).
- A segunda é o `HEALTH_DATA_KEY` (cifra os dados de saúde).

⚠️ Guarda uma cópia do `HEALTH_DATA_KEY` num gestor de palavras-passe. Se se perder, os dados de saúde guardados deixam de se poder ler.

### 3. Copiar o endereço da base de dados
console.neon.tech → projeto **nutaveo** → botão **Connect** → copia o endereço (`postgresql://…`, com "pooled" ligado). Este é o `DATABASE_URL`.

### 4. Guardar os segredos (nunca no chat nem no Git)
**Na Cloudflare** (a API usa-os): dash.cloudflare.com → Workers & Pages → **nutaveo-api** → Settings → **Variables and Secrets** → Add → tipo **Secret**:
- `DATABASE_URL`
- `BETTER_AUTH_SECRET`
- `HEALTH_DATA_KEY`

**No GitHub** (para criar as tabelas em cada publicação): github.com/carloslopesapp-ia/nutaveo → Settings → Secrets and variables → Actions → New repository secret:
- `DATABASE_URL`

### 5. Publicar
Depois de juntar o PR ao `main`, o GitHub cria as tabelas no Neon e publica tudo. Testa em https://app.nutaveo.com: cria uma conta com o teu email.

## Antes do lançamento (não bloqueia agora)
- **Textos legais**: a app aponta para `nutaveo.com/<idioma>/privacy` e `/terms`. O rascunho está em [docs/legal/privacidade-rascunho.md](legal/privacidade-rascunho.md) e deve ser revisto por um jurista; as páginas entram na sessão do site.
- **Registo de atividades de tratamento** e avaliação de impacto (AIPD), porque há dados de saúde em larga escala.

## Correr no computador (sem tocar no Neon)
```bash
pnpm install
pnpm --filter @nutaveo/api dev:memory   # API com base em memória; os links dos emails aparecem no terminal
pnpm --filter @nutaveo/app dev          # app em http://localhost:5173
```

## API
| Rota | Para quê |
| --- | --- |
| `/auth/*` | Criar conta, entrar, sair, confirmar email, recuperar palavra-passe |
| `GET /me` | Estado da conta (consentimentos, perfil completo) |
| `GET/PUT /me/profile` | Perfil |
| `PUT /me/locale` | Idioma dos emails |
| `GET/PUT/DELETE /me/health` | Dados de saúde (exige consentimento) |
| `GET/POST /me/consents` | Ver e mudar consentimentos |
| `GET /me/export` | Descarregar os meus dados |
| `DELETE /me` | Apagar a conta (corpo `{"confirm":"DELETE"}`) |

Mudar uma tabela: editar `apps/api/src/db/schema.ts` e correr `pnpm --filter @nutaveo/api db:generate`.
