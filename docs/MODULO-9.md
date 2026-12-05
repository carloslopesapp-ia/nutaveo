# Módulo 9: Exercício físico em casa + planeamento

**Analogia:** um ficheiro de fichas de treino com um calendário na parede. Cada ficha explica um exercício; o calendário diz em que dia o fazes.

## O que foi feito
- **36 exercícios** em 7 categorias: braços e peito, pernas e glúteos, abdominais e tronco, cardio em casa, equilíbrio e mobilidade, alongamentos, caminhada e corrida (a única parte fora de casa).
- **Material:** só o peso do corpo, cadeira, cabo de vassoura, fita elástica, bola de pilates.
- **Por idades:** 16–29, 30–49, 50–64, 65+. A app escolhe a faixa pelo ano de nascimento do perfil (podes mudar). As séries, repetições e tempos de referência baixam com a idade; os exercícios para 65+ são todos fáceis e sem saltos.
- **Cada exercício:** título, imagem, vídeo, passos, séries × repetições (ou segundos, ou minutos), descanso, nível, material e um "cuidado".
- **Plano semanal e mensal:** pões exercícios em dias, marcas "feito", tiras, e podes **repetir a semana nas 4 semanas seguintes**. A semana começa à segunda.
- Favoritos. 5 idiomas (pt-PT, pt-BR, es-ES, en-GB, en-US). Aviso de que não substitui o médico em todos os ecrãs.

## Como se alimenta o conteúdo
**Desde a migração 0017 os exercícios estão na base de dados e geridos no painel admin (ver [ADMIN-EXERCICIOS.md](ADMIN-EXERCICIOS.md)).** O que está abaixo foi a origem dos 36 exercícios iniciais.

1. Uma entrada em `packages/domain/src/exercises.ts` (categoria, material, idades, nível, séries/repetições).
2. Os textos nos 5 ficheiros `packages/i18n/src/content/exercises/<idioma>.json`.
3. Os testes falham se faltar um idioma, um passo ou texto vazio.

## Imagens e vídeos (R2, bucket das receitas)
Ficheiros públicos por slug (ex.: `squat`):
- imagem: `exercises/squat.webp` (ou `.jpg`)
- vídeo: `exercises/squat.mp4` (ou `.webm`)

Sem ficheiro, a app mostra o ícone da categoria e não mostra o vídeo. O vídeo suporta pedidos por partes (Range), que o Safari exige. Não foram gerados vídeos nem imagens (sem gastar créditos Magnific).

## API
| Rota | Para quê |
| --- | --- |
| `GET /me/exercises` | lista, favoritos e faixa etária do perfil |
| `PUT /me/exercises/:slug/favorite` | favorito |
| `GET /me/exercise-plan?from=&to=` | plano (máx. 62 dias) |
| `POST /me/exercise-plan` | `{date, slugs}` junta a um dia (máx. 12 por dia) |
| `POST /me/exercise-plan/repeat` | `{from, weeks}` repete a semana |
| `PATCH/DELETE /me/exercise-plan/:id` | feito / tirar |
| `GET /exercises/:slug/image` e `/video` | públicos |

Base de dados: `exercise_favorite` e `exercise_plan` (migração `0007_modulo9_exercicio.sql`). Apagam-se com a conta e vão na exportação RGPD. Não usa dados de saúde.

## Linguagem
Só informativa: sem diagnósticos nem tratamentos; as séries e repetições são "valores de referência". O teste de conteúdo recusa doses e termos médicos.

## O que o Carlos tem de fazer
1. Imagens e vídeos dos 36 exercícios no R2 (ou pedir para os gerarmos, com o OK dele para créditos).
2. Revisão por um profissional de exercício/saúde dos passos e dos valores por idade.
3. Migração `0007` corre com o deploy habitual.

## Backlog
Mais exercícios, planos prontos ("semana para iniciantes"), lembretes, cronómetro de séries, exercícios no admin.
