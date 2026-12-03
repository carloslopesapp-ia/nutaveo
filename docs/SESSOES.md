# Plano de sessões (uma por módulo)

Regra: **Opus** planeia e trata do que é crítico (dados de saúde, login, dinheiro). **Sonnet** constrói. **Haiku** traduz e escreve textos.
Esforço "high" por padrão; "max" só em problemas difíceis.

| Sessão | Módulo | Modelo | Esforço |
| --- | --- | --- | --- |
| 1 | Fase 0: preparação (monorepo, Workers, deploy) | Opus 5.5 | high |
| 2 | Módulo 0: Login + perfil + RGPD (Neon, Better Auth) | Opus 5.5 | high |
| 3 | Módulo 2: Países e idiomas (preços por país, moeda) | Sonnet 5.5 | high |
| 4 | Módulo 1: Demo e pagamentos (Eupago, Moloni, créditos) ✓ | Opus 5.5 | high |
| 5 | Módulo 3: Leitura de prato (foto, IA, nutrientes) ✓ | Opus 5.5 | high |
| 6 | Módulo 4: Supermercado (código de barras, frescos, comparação) ✓ | Opus 5.5 | high |
| 7 | Módulos 10 e 11: Perigos alimentares e aditivos ✓ | Sonnet 5.5 | high |
| 8 | Módulo 6: Dicionário de alimentos | Sonnet 5.5 | medium |
| 9 | Módulo 5: Receitas (e conteúdos no admin) | Sonnet 5.5 | medium |
| 10 | Módulo 8: Saber de diabetes | Opus 5.5 (texto sensível de saúde) | high |
| 11 | Módulo 9: Exercício físico + planeamento | Sonnet 5.5 | medium |
| 12 | Módulos 7 e 12: Desperdício e dicas | Sonnet 5.5 | medium |
| 13 | Site nutaveo.com (páginas SEO, QR, 5 idiomas) | Sonnet 5.5 + Haiku 5.5 para textos | medium |
| 14 | Agente de consulta + convites | Opus 5.5 | high |
| 15 | Revisão de segurança e RGPD antes do lançamento | Opus 5.5 | max |

Traduções e textos de SEO em qualquer sessão: trocar para Haiku 5.5 com `/model`.

Por fazer com Haiku 5.5 (esforço medium), numa sessão curta: traduzir os textos livres dos 133 aditivos para es-ES, en-GB e en-US (ver `docs/MODULO-11.md`).
