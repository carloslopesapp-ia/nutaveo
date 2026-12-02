# Módulo 3: Leitura de prato

Plano: https://claude.ai/artifact/8WAf6fjaPFKeUFTQzgbVtX

## O que ficou feito

- **Ler um prato por foto**: botão "Tirar foto" (câmara) ou "Escolher da galeria". A app reduz a foto (máx. 1600 px) e tira a localização antes de enviar.
- **IA: Claude Sonnet 5.5** (decisão do Carlos). Só recebe a foto e o idioma. Devolve alimentos, gramas estimadas, nutrientes, alergénios prováveis. Mudar de modelo = mudar `AI_MODEL` em `apps/api/wrangler.jsonc`. Adaptador em `apps/api/src/vision/` (como o dos pagamentos).
- **Conselhos pelo perfil** feitos pelas regras da Nutaveo (`packages/domain/src/plates.ts`), nunca pela IA: diabetes (hidratos e açúcares), tensão alta (sal), colesterol (gordura saturada), celíaca (glúten), lactose, alergias, dieta vegetariana/vegana, carne processada, fibra e proteína. Referências OMS/EFSA. Só usam dados de saúde com consentimento, e não se guardam: calculam-se ao mostrar.
- **Resultado**: alimentos com gramas (a pessoa pode corrigir; 0 tira o alimento), conselhos, nutrientes, minerais, "Pode conter", aviso "valores estimados". Histórico com apagar uma ou todas.
- **Demo e limites**: usa a porta do Módulo 1 (8 pratos grátis). Só conta leitura bem-sucedida: foto que não é comida ou IA em falha não gasta. Assinantes: 30 pratos por 24 horas (`PLATE_LIMITS`).
- **Fotos**: Cloudflare R2, bucket privado `nutaveo-plates` com jurisdição UE. Apagadas sozinhas aos 30 dias (tarefa diária das 9h UTC); o texto da leitura fica. Apagar a conta apaga as fotos; exportar os dados inclui as leituras.
- Textos nos 5 idiomas. "Leituras sem limite" passou a "todos os dias" (há limite diário).
- 19 testes novos (46 no total).

Analogia: a IA é o olho (vê e pesa a olho); as regras da Nutaveo são o livro de consulta (dão o conselho). O olho nunca vê o perfil de saúde.

## O que o Carlos tem de fazer (antes de juntar o PR)

### 1. Bucket R2 (senão o deploy da API falha)
Cloudflare → R2 → **Create bucket** → nome `nutaveo-plates` → Location: **Specify jurisdiction → European Union (EU)** → Create. Não ligar acesso público.

### 2. Chave da Anthropic (nunca no chat nem no Git)
1. console.anthropic.com → criar conta da empresa → Billing → carregar saldo (ex.: 20 €, cerca de 1.000 pratos com Sonnet). Ativar recarga automática com limite, se quiseres.
2. Settings → API Keys → Create Key (nome "nutaveo-api").
3. Cloudflare → Workers & Pages → **nutaveo-api** → Settings → Variables and Secrets → tipo **Secret** → `ANTHROPIC_API_KEY`.

Sem a chave a app funciona: "Ler um prato" responde "ainda não está disponível".

### 3. Política de Privacidade
Acrescentar a Anthropic (EUA) como subcontratante para a análise das fotos (só a foto, sem dados pessoais, sem treino de modelos) e o prazo de 30 dias das fotos.

### 4. Base de dados
A migração `0002_modulo3_leitura_prato.sql` corre sozinha no deploy (como as anteriores).

## Correr no computador

```bash
pnpm --filter @nutaveo/api dev:memory   # API em memória, IA simulada (devolve sempre bacalhau com batatas)
pnpm --filter @nutaveo/app dev          # app em http://localhost:5173
```

## API

| Rota | Para quê |
| --- | --- |
| `POST /me/plates` | Foto no corpo (`image/jpeg`, `png`, `webp`, até 5 MB) → leitura |
| `GET /me/plates` | Histórico (30 de cada vez; `?before=<data>` para mais) |
| `GET /me/plates/:id` | Leitura com conselhos |
| `PATCH /me/plates/:id` | Corrigir gramas `{ grams: [...] }` |
| `GET /me/plates/:id/photo` | A foto, enquanto existir |
| `DELETE /me/plates/:id` / `DELETE /me/plates` | Apagar uma / todas |

Erros: `demo_exhausted` (402), `daily_limit` (429), `not_food` (422), `vision_unavailable` (503), `vision_error` (502).

## Custos (estimativa, a confirmar com fotos reais)
Cerca de 0,02 € por prato com Sonnet 5.5. Um assinante que leia 3 pratos por dia custa ~20 €/ano; o limite de 30 por dia impede abusos. O modelo e o custo real ficam guardados em cada leitura (coluna `model`) para comparar mais tarde.

## Fica para depois
- Comparar Sonnet e Haiku com 50 fotos reais (qualidade vs custo).
- Base de alimentos própria (Módulo 6) para afinar os nutrientes em vez de confiar só na estimativa da IA.
- Planeamento de refeições a partir do histórico.
