# Painel admin: receitas por país (fase 2)

Analogia: cada país tem a sua despensa (a tabela oficial). Uma receita só abre a despensa do seu país.

## O que foi feito
- **Tabelas completas** (migração `0009`): a coluna `food_composition.ext` guarda, além dos 12 nutrientes de sempre, vitaminas A, D, E, K, C, B1, B2, B3, B6, B12, folatos, gorduras mono/poli/trans, colesterol, amido, água, fósforo, zinco, cobre, manganês, selénio, iodo e sódio. Só aparece o que a tabela do país mede. Gerado por `apps/api/scripts/import_foods.py --ext-only` a partir dos ficheiros em `Nutaveo/tabelas` (13 654 alimentos). O script também passou a converter unidades (mg/kg, µg) nas linhas da EFSA.
- **Base de dados** (migração `0010`): `recipe_category` (17 categorias iniciais, nomes nos 5 idiomas), `recipe`, `recipe_ingredient`, `recipe_step`. O ingrediente tem chave estrangeira para a tabela de alimentos.
- **API** (`apps/api/src/routes/adminRecipes.ts`, só ADMIN_EMAILS): ver o cabeçalho do ficheiro.
- **Painel**: Receitas > Lista de receitas, Categorias, Imagens e vídeos (as 20 receitas estáticas continuam aqui).

## Regras importantes
1. **Ingredientes só do país**: PT = INSA, ES = EFSA, BR = TACO, UK = CoFID, US = USDA. A API recusa outra tabela (`wrong_table`) e códigos que não existam nela. Não há recurso a CoFID/USDA (ao contrário da app). Não se muda o país de uma receita que já tem ingredientes.
2. **Receita escrita no idioma do país**. Os textos do painel estão nos 5 idiomas; as traduções do pt-PT (es-ES, en-GB, en-US e pt-BR) estão **por rever** (chaves `admin.rb.*`).
3. **Nutrientes** = soma dos valores da tabela. "n/d" quer dizer que a tabela não mede (não é zero). "*" = algum ingrediente sem o valor, o total pode estar por baixo. Total e por porção.
3b. **Quantidade + unidade + nome** (migração `0011`): cada ingrediente leva quantidade e unidade (g, kg, oz, lb, ml, cl, dl, l, fl oz, colher de chá, colher de sopa, chávena) e **un** (unidade, ex.: 2 ovos: pede o peso de 1 unidade, com 50 g sugerido para o ovo). A API guarda sempre as **gramas** (é com elas que se calculam nutrientes e custo). Líquidos passam a gramas por densidade: azeite e óleos 0,92 g/ml, o resto como água (1,0). É uma estimativa; para ser exato usa-se gramas. O nome mostrado na receita é editável («lula pequena», sem «(4 marcas)»); o alimento da tabela (e os nutrientes) não muda. A IA de foto e de custo recebem o nome editado.
3c. **Pesquisa**: lista logo à 1.ª letra e aceita plurais simples («lulas» encontra «lula»).
3d. **Etiquetas (CRUD)** (migração `0012`, tabela `recipe_tag`): menu Receitas → Etiquetas. As 13 de origem (lactose, glúten, ovo, peixe, marisco, frutos de casca rija, amendoim, soja, sésamo, aipo, mostarda, carne, origem animal) não se apagam (a API calcula-as), mas mudam de nome e ganham palavras-chave. As novas têm código fixo, nome nos 5 idiomas e palavras-chave: se o nome de um ingrediente tiver uma delas (plural incluído), a etiqueta junta-se sozinha; também se juntam à mão em cada receita. Apagar uma etiqueta nova tira-a de todas as receitas.
3e. **Custo: corrigir fontes**: cada fonte de preço tem lápis (mudar a ligação, só https) e lixo (tirar a fonte). Os totais não mudam. O pedido à IA exige a página do produto exato (presunto não vai para carne).
3f. **Erros da IA**: se a foto ou o custo falharem, o painel mostra a causa técnica da OpenAI/Anthropic (sem chaves) entre parênteses.
3g. **Descrição, caixas e temperos** (migração `0013`): a receita tem uma **descrição** (até 600 letras, por baixo do título); logo a seguir aos dados aparecem **5 caixas em destaque** (energia, proteínas, hidratos, gordura, fibra) com o total do prato e o valor por porção (* = algum ingrediente sem o valor na tabela). Os **temperos** são texto livre com a medida ao lado (não vêm da tabela nem entram nas contas); a IA de foto sabe que existem. Medidas novas: **dente(s)** e **folha(s)** (como "un", pedem o peso de 1 unidade; sugestão de 4 g para o alho) e **q.b.** (só nos temperos).
3h. **Supermercados e preço por loja** (migração `0014`, tabela `price_store`, separada da lista de compras da app): menu *Receitas → Supermercados* (criar, editar, apagar; já vêm 19 de origem nos 5 países). No cartão de custos escolhe-se o supermercado (ou "qualquer"); a IA pesquisa **só no site dessa loja** (`allowed_domains`) e só ficam fontes cujo endereço pertence a esse site. Se não houver preço, a API responde `price_not_found` (422) e o painel diz "não encontrei preços no X" e oferece pesquisar noutro supermercado do mesmo país. A loja usada fica na receita (`cost_supermarket`) e aparece como "Preços de X".
3i. **Ficha A4 em PDF**: botão "Gerar PDF (A4)" no topo do editor. Abre a impressão com uma folha só; escolhe-se "Guardar como PDF". Cabeçalho (título, descrição, etiquetas, foto), faixa com ícones (porções, preparação, cozedura, dificuldade em barras, escala de preço € a €€€€ por porção com o intervalo e o supermercado), ingredientes, temperos, passos, tabelas de **vitaminas** e **minerais** (por porção e total do prato; só aparecem os que têm valor) e, no rodapé, as 5 caixas de totais e o aviso de que não substitui o médico. Se houver muito texto, encolhe sozinho (zoom) até caber. Escala de preço (por porção, em euros equivalentes): até 1,5 = €, até 3 = €€, até 5 = €€€, acima = €€€€. Código: `apps/admin/src/lib/recipePdf.ts`.
4. **Publicar** exige título, ingredientes, passos e tempo.
5. **Etiquetas** (lactose, glúten, ovo, peixe, marisco, frutos de casca rija, amendoim, soja, sésamo, aipo, mostarda, carne, origem animal): calculadas pela prateleira do dicionário e por palavras do nome (PT, ES, EN), editáveis. São uma ajuda: confirmar sempre.
6. **Foto**: ficheiro (PNG, WebP, JPEG até 5 MB) ou IA (OpenAI gpt-image, PNG com fundo transparente). O pedido leva as gramas **já divididas pelas porções** (300 g para 2 = 150 g) e, sem prompt, "prato isolado, sem mesa, copos nem talheres". A IA gera uma **proposta** que só entra na receita depois de o Carlos a aceitar.
   - **Honestidade**: a IA desenha, não pesa. As gramas guardadas na receita são a verdade; a imagem é ilustração. Distinguir azeite de óleo pelo brilho é pouco fiável: serve de pista, não de prova. Para a leitura de pratos comparar tamanhos, o caminho mais firme é usar sempre o mesmo prato, ângulo e luz, e validar as imagens aceites.
7. **Custo**: Claude (com pesquisa na web) procura preços de supermercado no país, devolve intervalo, moeda do país, fontes (links) e data. Sem fontes https não guarda nada.

## Para ligar em produção (Carlos)
1. Segredo `OPENAI_API_KEY` na API (Cloudflare → Workers → nutaveo-api → Variables and Secrets). Sem ele, "Gerar foto" responde "IA ainda não ligada". O modelo está em `AI_IMAGE_MODEL` (`wrangler.jsonc`); o modelo `gpt-image-1` foi desligado pela OpenAI em 23-10-2026; usamos `gpt-image-2.5-flare`, que aceita fundo transparente (PNG).
2. O custo usa o `ANTHROPIC_API_KEY` que já existe (precisa da pesquisa na web ativa na conta Anthropic).
3. Correr as migrações 0009 e 0010 no Neon.
4. Custos: cada foto e cada pesquisa de custo gasta créditos das contas OpenAI e Anthropic.

## Ainda não está feito
- A app (`/me/recipes`) continua a ler as 20 receitas do código. Falta: ler as publicadas da base de dados, no país da pessoa, e importar as 20 existentes para a base de dados.
- Reordenar ingredientes (os passos já se reordenam).
- Imagens servidas à app (rota pública das imagens de `recipe-db/`).
