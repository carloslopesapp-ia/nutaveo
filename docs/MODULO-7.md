# Módulo 7: Desperdício alimentar

Analogia: duas gavetas. Numa, o caderno de truques "aproveitar em vez de deitar fora". Na outra, o frigorífico e a despensa mostrados por foto, que viram 1, 2 ou 3 receitas.

## O que foi feito

**1. Artigos "aproveitar" (11 artigos, 5 idiomas)**
Cada artigo tem título, imagem do que ia para o lixo, imagem do resultado, passos, tempo, conservação (dias e local), segurança alimentar e nutrientes pelas tabelas oficiais. Quando há linha na tabela para a parte que se deita fora (por exemplo casca de batata), a app compara casca e alimento inteiro e diz em que nutrientes a casca tem mais. Sem linha na tabela, não se inventa comparação.

Artigos: casca de batata crocante, chá de casca de laranja, casca de limão seca, folhas de beterraba salteadas, sopa de folhas de rabanete, sementes de abóbora torradas, croutons de pão duro, rabanadas de pão duro, bolachas de banana madura e aveia, molho de tomates moles, bolinhos de arroz de sobras.

**2. Frigorífico e despensa por foto**
- Foto do frigorífico e/ou da despensa (até 4 fotos por leitura). A IA devolve só a lista de alimentos; a pessoa corrige (tirar, juntar, marcar "usar primeiro").
- Também dá para começar sem foto, escrevendo os alimentos (não gasta a demo).
- Pede 1, 2 ou 3 receitas. Cada receita diz o que já se tem, o que falta e junta o que falta à lista de compras.
- Mostra ainda receitas da Nutaveo que já dá para fazer e artigos "aproveitar" ligados ao que há em casa.
- Avisos de alergias e dieta são calculados na API com o perfil. O perfil e os dados de saúde nunca vão para a IA.
- As fotos **não são guardadas**. Fica só a lista, apagável, e entra na exportação RGPD.

## API (`/me/waste`, tudo com sessão)

| Rota | Para quê |
| --- | --- |
| GET `/articles?category=` e `/articles/:slug` | Lista e detalhe dos artigos |
| GET `/scans` | Histórico de leituras |
| POST `/scans?area=&scan=` | Foto (nova leitura, ou junta à existente) |
| POST `/scans/manual` | Começar com lista escrita |
| GET / DELETE `/scans/:id`, DELETE `/scans` | Abrir e apagar |
| PUT `/scans/:id/items` | Corrigir a lista |
| POST `/scans/:id/recipes {count}` | Gerar 1, 2 ou 3 receitas |
| GET `/waste/:slug/before` e `/after` (público) | Imagens do R2 |

Limites: 4 fotos por leitura, 60 alimentos, 10 leituras guardadas, 10 leituras por dia para assinantes, 20 pedidos de receitas por dia. A primeira foto gasta uma leitura de produto da demo (mesmo contador do Módulo 4); as seguintes e a lista escrita não gastam.

## Onde está

- `packages/domain/src/waste.ts`: artigos, categorias, regras de combinação, limites.
- `packages/i18n/src/content/waste/<idioma>.json`: textos dos artigos. Textos da interface: chaves `waste.*`.
- `apps/api/src/routes/waste.ts`, `services/waste.ts`, `vision/products.ts` (leitura da despensa e sugestão de receitas).
- `apps/app/src/screens/Waste.tsx`.
- Migração `0008_modulo7_desperdicio.sql` (tabela `waste_scan`): corre com o deploy.
- Ingredientes novos nas receitas (casca de batata, laranja, beterraba, rabanete, sementes de abóbora, pão, arroz cozido, pimenta, etc.), sempre ligados às tabelas oficiais.

## Imagens (R2)

Sem imagens por agora: a app mostra um ícone. Quando as houver, enviar para o R2 com estes nomes:
`waste/<slug>-before.webp` e `waste/<slug>-after.webp` (também aceita `.jpg`).
Não foram gastos créditos Magnific.

## O que o Carlos tem de fazer

1. Imagens dos 11 artigos (antes e depois) no R2.
2. Rever com um profissional de saúde os textos de segurança alimentar e os prazos de conservação (arroz no máximo 1 dia, pão com bolor deita-se fora inteiro, ovos bem cozinhados, casca seca bem seca antes de guardar).
3. Confirmar que a leitura do frigorífico gastar o contador "produto" da demo é o que quer.
4. Política de privacidade: mencionar que as fotos do frigorífico/despensa não ficam guardadas e que a lista fica até a pessoa apagar.

## Para acrescentar um artigo

Acrescentar a definição em `waste.ts` (ingredientes das chaves das tabelas), os textos nos 5 idiomas e correr os testes: eles verificam os mesmos artigos e passos em todos os idiomas, que não há doses nem promessas de saúde, e a ortografia de cada idioma.
