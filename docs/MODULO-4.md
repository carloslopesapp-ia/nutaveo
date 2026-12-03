# Módulo 4: Supermercado

Plano: https://claude.ai/artifact/5EizZc7qVLrePtqAK1BQce

Analogia: o supermercado tem duas portas. Nos **frescos** não há rótulo, por isso a app vê o produto e vai buscar os números à tabela oficial de alimentos (o "livro" de cada país). Nos **embalados** já há rótulo e código de barras, por isso a app lê o que lá está. Ao lado ficam dois cadernos: a **lista de interesses** e a **lista de compras**.

## O que ficou feito

- **Frescos**: foto → a IA (Sonnet 5.5) diz o que é (ex.: "Sardinha") → a API procura na tabela oficial e mostra os nutrientes por 100 g, com a fonte. "Não é isto?" deixa escolher outro alimento da tabela. Se a tabela não tiver o alimento, usa a estimativa da IA e diz "Valor estimado".
- **Comparar dois frescos** (sardinha vs carapau): tabela lado a lado, a cor marca quem tem mais de cada nutriente.
- **Embalados**: código de barras ou QR lido **no telemóvel** (a foto do código não sai do aparelho) → Open Food Facts. Se o produto não existir ou não tiver tabela → foto do rótulo e a IA lê a tabela, os ingredientes e os aditivos. Também dá para escrever os números do código.
- **Validade**: foto da data (lida com Haiku 5.5, mais barato) ou escrever à mão. Mostra os dias que faltam e explica a diferença entre "Consumir até" (segurança) e "De preferência antes de" (qualidade, evita desperdício). Não gasta leitura.
- **Aditivos**: os 133 aditivos da app do Carlos (`packages/domain/src/data/additives.pt-PT.json`). Cada código E do produto aparece com função, "quem deve ter cuidado" e destaque quando toca ao perfil (dieta vegana/vegetariana, alergia a sulfitos/ovo/soja/leite, tensão alta). Os textos dos aditivos estão só em português por agora (ver "Fica para depois").
- **Semáforo** por 100 g (limites da FSA do Reino Unido) para gordura, saturada, açúcares e sal. Conselhos pelo perfil (diabetes, tensão, colesterol, celíaca, lactose, alergias) feitos por regras da Nutaveo, nunca pela IA, como no Módulo 3.
- **Interesses**: nome, foto, preço (na moeda do país), supermercado. Cria o supermercado na mesma janela. O mesmo produto pode estar em vários supermercados; "Continente" e "continente" contam como o mesmo supermercado. "Guardar nos interesses" a partir de uma leitura leva o nome e a foto.
- **Compras**: escrever ou escolher dos interesses (mostra preço e onde), riscar, "Tirar o que já comprei".
- **Demo e limites**: 16 produtos grátis (contador do Módulo 1). Só conta leitura bem-sucedida. Assinantes: 60 produtos por 24 horas. Listas grátis e sem contar.
- **Fotos**: mesmo bucket R2 (`nutaveo-plates`, UE). Fotos das leituras apagadas aos 30 dias (tarefa das 9h); fotos dos interesses ficam enquanto o item existir. Apagar conta apaga tudo; exportar inclui leituras, supermercados, interesses e compras.
- Correção ao Módulo 3: "Apagar histórico" dos pratos passou a apagar só as fotos dos pratos.
- Textos nos 5 idiomas. 17 testes novos (63 no total).

## De onde vêm os números (licenças verificadas em 2026-12-02)

| País | Tabela | Alimentos | Uso numa app paga | Estado |
| --- | --- | --- | --- | --- |
| UK | CoFID 2021 (McCance and Widdowson) | 2886 | Sim, Open Government Licence v3 (citar a fonte) | Carregada |
| US | USDA FoodData Central (Foundation + SR Legacy, out. 2026) | 8223 | Sim, domínio público (CC0) | Carregada |
| PT | INSA, Base de Dados da Composição de Alimentos v7.1 (2026) | 1376 | O ficheiro pede a fonte visível; uso comercial por confirmar | Carregada (decisão do Carlos, 2026-12-03) |
| ES | Painel europeu da EFSA, dados de Espanha (em vez da BEDCA) | 578 | EFSA autoriza reutilizar citando a EFSA; os dados vêm de várias fontes | Carregada (decisão do Carlos, 2026-12-03) |
| ES | BEDCA (AESAN) | – | Exige autorização expressa | Fora |
| BR | TACO 4.ª edição (NEPA/UNICAMP) | 591 | Descarga livre, sem termos escritos | Carregada (decisão do Carlos, 2026-12-03) |
| Todos | Open Food Facts (embalados) | – | Sim, ODbL (citar; não montar base própria com os dados) | Ativo |

Ordem de procura: a tabela do país primeiro, depois CoFID e USDA. A app mostra sempre a fonte (o INSA com a frase exata que pede).

**Valores que faltam:** a TACO não tem açúcares e o painel da EFSA só tem açúcares em ~30% dos alimentos. Na base ficam `null` e a API completa-os com a estimativa da IA (ou, ao trocar de alimento, com o valor que a leitura já tinha). A app avisa com `shop.gapNote`. Assim nunca aparece "0 g de açúcar" numa fruta só porque a tabela não mediu.

**Qualidade do painel da EFSA:** junta várias fontes e tem erros (ex.: sardinha com 18 mg de potássio). Quando a AESAN autorizar a BEDCA, trocar.

## Atualizar as tabelas

Ficheiros em `Nutaveo/tabelas` no Mac do Carlos. O USDA completo tem 1,8 GB; filtrar primeiro para Foundation + SR Legacy (pasta `_usda_filtrado_nutaveo`). Depois:

```
python3 apps/api/scripts/import_foods.py \
  --cofid "McCance_Widdowsons_..._2021..xlsx" --insa insa_tca.xlsx --taco Taco-4a-Edicao.xlsx \
  --efsa-es "Espanha-European Food Composition Dashboard.csv" --usda _usda_filtrado_nutaveo \
  --out apps/api/migrations/000N_tabelas_alimentos.sql
```

## O que o Carlos tem de fazer

### 1. Confirmar por escrito o uso comercial
Os textos estão em `modulo-4/pedidos-autorizacao.md` (pasta do projeto): INSA, AESAN/BEDCA e NEPA/UNICAMP.

### 2. Política de Privacidade
Acrescentar Open Food Facts (recebe só o código de barras, sem dados pessoais) e o prazo de 30 dias das fotos de produtos.

### 3. Nada novo na Cloudflare
Usa o mesmo bucket e a mesma chave da Anthropic. As migrações `0003` e `0004` (tabelas, ~3,5 MB) correm sozinhas no deploy.

## Correr no computador

```bash
pnpm --filter @nutaveo/api dev:memory   # API em memória: IA simulada (sardinha), código 5601234567892 de exemplo
pnpm --filter @nutaveo/app dev          # app em http://localhost:5173
```

## API

| Rota | Para quê |
| --- | --- |
| `POST /me/products/fresh` | Foto de um fresco → leitura |
| `POST /me/products/barcode` | `{ code }` (números ou texto do QR) → Open Food Facts |
| `POST /me/products/label?barcode=` | Foto do rótulo → leitura |
| `POST /me/products/:id/expiry?today=` | Foto da data → validade |
| `PATCH /me/products/:id` | `{ expiry }` e/ou `{ food: { source, code } }` |
| `GET /me/products/foods?q=` ou `?id=` | Procurar na tabela |
| `GET/DELETE /me/products`, `GET/DELETE /me/products/:id`, `GET /me/products/:id/photo` | Histórico |
| `GET/POST/DELETE /me/supermarkets` | Supermercados |
| `GET/POST/PATCH/DELETE /me/interests`, `PUT/GET /me/interests/:id/photo` | Interesses |
| `GET/POST/PATCH/DELETE /me/shopping` (`DELETE ?done=true`) | Compras |

Erros novos: `barcode_not_found` e `barcode_no_nutrition` (404, não gastam), `qr_without_barcode` (422), `invalid_barcode` (400), `no_nutrition_table` (422), `no_date` (422), `catalog_error` (502), `list_limit` (409).

## Custos (estimativa)
Fresco ou rótulo ~0,02 € (Sonnet 5.5); data ~0,005 € (Haiku 5.5); código de barras conhecido: 0 €.

## Fica para depois
- Traduzir os textos dos 133 aditivos para ES e EN (sessão dos aditivos, com Haiku 5.5).
- BEDCA quando a AESAN autorizar (substitui o painel da EFSA em Espanha).
- Leitura contínua do código pela câmara (hoje é por foto).
