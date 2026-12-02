# Nutaveo

Educação alimentar: saber o que comes para viver com saúde. PWA + backend para PT, ES, BR, UK e EUA.

## Estrutura

```text
apps/site    → nutaveo.com        (Astro, site público e SEO)
apps/app     → app.nutaveo.com    (React + Vite, PWA)
apps/admin   → admin.nutaveo.com  (React + Vite, backoffice)
apps/help    → help.nutaveo.com   (Astro, ajuda)
apps/api     → api.nutaveo.com    (Hono em Cloudflare Workers)
packages/i18n → traduções pt-PT, pt-BR, es-ES, en-GB, en-US
packages/domain → regras e listas partilhadas (perfil, saúde, consentimentos)
```

Tudo corre na Cloudflare. Base de dados Neon (Frankfurt). Login, perfil e RGPD: [docs/MODULO-0.md](docs/MODULO-0.md).

## Comandos

```bash
pnpm install      # instala tudo
pnpm dev          # arranca todos os projetos em modo de desenvolvimento
pnpm typecheck    # confirma os tipos
pnpm build        # constrói tudo
```

Portas locais: app 5173, admin 5174, site 4321, help 4322, api 8787.

## Deploy

Cada push para `main` publica tudo na Cloudflare (`.github/workflows/deploy.yml`).
Primeira configuração: [docs/FASE-0.md](docs/FASE-0.md). Plano por sessões: [docs/SESSOES.md](docs/SESSOES.md).
