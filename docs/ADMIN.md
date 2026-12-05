# Painel admin (admin.nutaveo.com)

Analogia: até aqui o menu do restaurante estava impresso (conteúdo no código). O painel é o quadro de giz.

## Fase 1 (feita)
- Layout do bloco shadcn **sidebar-07** (barra lateral recolhível, grupos com submenus, utilizador em baixo, cabeçalho com breadcrumb), com as cores, letras e logótipo do design system Nutaveo. Tailwind v4 + componentes shadcn copiados para `apps/admin/src/components/ui`.
- Menu em `apps/admin/src/nav.ts`: cada módulo novo entra aqui.
- Entrar com a mesma conta da app. Só passa quem está no segredo **ADMIN_EMAILS** da API (email confirmado). Segunda fechadura recomendada: Cloudflare Access à frente de admin.nutaveo.com.
- Imagens e vídeos dos conteúdos que já existem (vão para o R2 nas pastas que a app já lê):
  - receitas: `recipes/<slug>.webp|jpg`
  - exercícios: `exercises/<slug>.webp|jpg` e `.mp4|webm`
  - desperdício: `waste/<slug>-before|after.webp|jpg`
- Rotas da API: `GET /admin/me`, `GET /admin/media/:kind`, `PUT|DELETE /admin/media/:kind/:slug/:slot`. Confirma o formato pelos primeiros bytes; limites 5 MB (imagem) e 50 MB (vídeo). Cada ação fica no `audit_log`.

## Para ligar em produção (Carlos)
1. Cloudflare → Workers → nutaveo-api → Settings → Variables and Secrets: segredo `ADMIN_EMAILS` com o teu email.
2. Zero Trust → Access → Applications: proteger `admin.nutaveo.com` (só o teu email).

## Próximas fases
2. 1.º conteúdo na base de dados (Neon) com criar/editar/rascunho/publicar e 5 idiomas.
3. Exercícios, dicas e desperdício. 4. Dicionário, perigos e aditivos (campo "revisto por profissional"). 5. Consulta: tabelas, utilizadores, pagamentos.

## Fase 2 (receitas): ver [ADMIN-RECEITAS.md](ADMIN-RECEITAS.md)

## Fase 3 (exercícios): ver [ADMIN-EXERCICIOS.md](ADMIN-EXERCICIOS.md)
