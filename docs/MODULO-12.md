# Módulo 12: Dicas alimentares

Analogia: um **calendário de destacar folhas**. Todos os dias sai uma folha (a dica do dia, igual para toda a gente) e no armário ficam as outras 29, arrumadas em 10 gavetas (hidratação, fibra, proteína, ferro, cálcio, potássio, conservação, preparação, compras, hábitos).

Inspirado no exemplo do Carlos ("Herbário", `dicas.carloslopesapp.workers.dev`), que a sessão não conseguiu abrir (rede bloqueada); foi feito a partir das 7 capturas de ecrã. **Os textos são originais da Nutaveo**: o exemplo cita a myfooddata como fonte e a Prefeitura de Belo Horizonte no dicionário, e não temos licença para os reutilizar.

## O que ficou feito

- **30 dicas nos 5 idiomas** (pt-PT, pt-BR, es-ES, en-GB, en-US), cada uma com título, resumo, texto curto, etiquetas e, em algumas, um número em destaque (ex.: "90 % de água na melancia e no morango").
- **Dica do dia** no ecrã Início, calculada pela data (sem servidor nem base de dados). Muda à meia-noite local e percorre as 30 dicas antes de repetir.
- **Índice** com pesquisa (sem acentos), filtro por categoria e filtro "Guardadas".
- **Ficha da dica**: número em destaque, texto, etiquetas, Guardar e Partilhar (partilha do telemóvel, ou copia o texto).
- **Guardadas**: ficam **só no aparelho** (não são dados de saúde nem de conta, por isso não vão para a API). Se o armazenamento estiver bloqueado, a app continua a funcionar.
- Sem IA, sem API, sem base de dados: custo zero. Cada idioma são ~20 KB que só se descarregam ao abrir o módulo ou o Início.
- 7 testes novos (99 no total): mesmas dicas e ordem nos 5 idiomas, campos neutros iguais, sem textos vazios, **sem doses** (regra da Nutaveo), ortografia de cada idioma e a dica do dia.

## O que fica para depois (decisão do Carlos)

O exemplo tem mais duas partes que **não** fiz neste módulo, porque dependem do dicionário (PR 9, ainda por fundir):

1. **"As fichas" de alimentos** (sardinha, maçã...): é o dicionário do Módulo 6. Não duplicar.
2. **"As tabelas" com ranking por nutriente** (ex.: água por 100 g, com barras): fazê-las com a nossa base `food_composition` (CoFID, USDA, INSA, TACO, EFSA), com a fonte à vista. Pede uma rota nova na API e testes com a base.
3. **Ligação ao dicionário**: na ficha de cada alimento, mostrar as dicas que o mencionam (as etiquetas das dicas já servem para isso).

Sugestão: fazer 2 e 3 numa pequena sessão depois do PR 9 entrar no main.

## O que o Carlos tem de fazer

1. **Rever os 30 textos** (idealmente com um nutricionista). Os números (90 %, 95 %, 8 g, 13 g, 360 mg) são valores aproximados que escrevi de memória a partir das tabelas de composição; conferir com a nossa base antes de publicar.
2. pt-BR, es-ES, en-GB e en-US são traduções minhas; pt-BR e en-US derivam de pt-PT e en-GB por troca de vocabulário. Vale uma leitura de um nativo.
3. Quando estiver publicado, o site de exemplo pode ser desligado. O conteúdo fica em `packages/i18n/src/content/tips/`.

## Onde está cada coisa

| O quê | Onde |
| --- | --- |
| Textos das dicas por idioma | `packages/i18n/src/content/tips/<idioma>.json` |
| Tipos e carregamento | `packages/i18n/src/tips.ts` |
| Categorias, lista de dicas, dica do dia | `packages/domain/src/tips.ts` |
| Textos da interface | `tips.*` nos 5 ficheiros de `packages/i18n/src/locales` |
| Ecrã, cartão do Início, guardadas | `apps/app/src/screens/Tips.tsx`, `apps/app/src/tips/` |
| Testes | `apps/api/test/tips.test.ts` |

Acrescentar uma dica: adicionar o id em `tipIds` e a entrada nos 5 JSON (um teste avisa se faltar num idioma).
