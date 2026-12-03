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

| País | Tabela oficial | Uso numa app paga | Estado |
| --- | --- | --- | --- |
| UK | CoFID (McCance and Widdowson) | Sim, Open Government Licence v3 (citar a fonte) | Pronto a carregar |
| US | USDA FoodData Central | Sim, domínio público (CC0) | Pronto a carregar |
| PT | INSA, Tabela da Composição de Alimentos | Licença não diz | Pedir autorização |
| ES | BEDCA (AESAN) | Exige autorização expressa | Pedir autorização |
| BR | TACO (NEPA/UNICAMP) | Licença não diz | Pedir autorização |
| Todos | Open Food Facts (embalados) | Sim, ODbL (citar; não montar base própria com os dados) | Ativo |

Enquanto não chega a autorização, PT/ES/BR usam CoFID e USDA (e a app mostra a fonte). Quando chegar, basta carregar a tabela e acrescentar a fonte a `LICENSED_FOOD_TABLES` em `packages/domain/src/supermarket.ts`.

## O que o Carlos tem de fazer

### 1. Descarregar as duas tabelas livres (5 minutos)
O meu computador na nuvem não chega a esses sites, por isso preciso que as descarregues para a pasta `Nutaveo/dados-alimentos`:
1. **CoFID**: gov.uk → "Composition of foods integrated dataset (CoFID)" → descarregar o Excel principal (cerca de 4,4 MB).
2. **USDA**: fdc.nal.usda.gov → Download Datasets → "Foundation Foods" e "SR Legacy", formato **CSV** (dois ficheiros zip; podes descompactar).

Depois eu corro `apps/api/scripts/import_foods.py`, que gera a migração `0004_tabelas_alimentos.sql`; entra sozinha no deploy seguinte. Até lá os frescos funcionam com a estimativa da IA.

### 2. Enviar os 3 pedidos de autorização
Os textos estão em `modulo-4/pedidos-autorizacao.md` (pasta do projeto): INSA, AESAN/BEDCA e NEPA/UNICAMP.

### 3. Política de Privacidade
Acrescentar Open Food Facts (recebe só o código de barras, sem dados pessoais) e o prazo de 30 dias das fotos de produtos.

### 4. Nada novo na Cloudflare
Usa o mesmo bucket e a mesma chave da Anthropic. A migração `0003_modulo4_supermercado.sql` corre sozinha no deploy.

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
- Tabelas INSA, BEDCA e TACO quando chegarem as autorizações.
- Leitura contínua do código pela câmara (hoje é por foto).
