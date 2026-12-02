# Módulo 1: Demo, pagamentos e créditos

## O que ficou feito

- **Demo**: cada conta tem 8 leituras de prato e 16 de produto, uma única vez. Só conta uma leitura bem-sucedida. A API decide (não a app). Os Módulos 3 e 4 usam `canRead()` antes de ler e `recordReading()` depois.
- **Assinatura anual** paga pela Eupago nos 5 países (decisão do Carlos): cartão em todos; mais MB WAY e Multibanco em Portugal, Bizum em Espanha e Pix no Brasil (`paymentMethodsByCountry` em `packages/domain/src/billing.ts`).
- **Só o aviso da Eupago desbloqueia** (webhook assinado com HMAC). O mesmo aviso repetido não dá nada a mais; um valor diferente do pedido não desbloqueia.
- **Direito de arrependimento (14 dias)**: se a pessoa não marcar "Quero começar já", o acesso só abre ao fim de 14 dias.
- **Fatura**: emitida e enviada ao cliente pela própria Eupago (decisão do Carlos). A API passa à Eupago o nome, o email e o NIF opcional. Não há ligação nossa ao Moloni.
- **Renovação** (decisão do Carlos): pagamento único por ano, sem cobrança automática. Emails de lembrete 30, 7 e 1 dia antes do fim (tarefa diária às 9h UTC), nos 5 idiomas. Nos últimos 30 dias, a Início mostra "Renovar". Renovar antes do fim soma o ano novo ao que falta.
- **Créditos**: carteira em forma de extrato (`credit_ledger`). A assinatura dá 100; pacote extra de 50. **Números provisórios** (o Carlos define-os quando o assistente existir), mudam-se em `CREDITS` (`packages/domain/src/billing.ts`).
- **Ecrãs**: faixa "Leituras grátis" na Início, ecrã "Assinatura Nutaveo", espera do MB WAY e da referência Multibanco, "Os meus créditos" na Conta. Tudo nos 5 idiomas.
- 11 testes novos (27 no total).

Analogia: é a bilheteira. Bilhete de prova à entrada; quando acaba, a porta das leituras fecha até comprar o passe anual. O passe traz uma carteira de fichas (créditos) para o futuro assistente.

## A validar com as chaves de sandbox

A documentação pública da Eupago não mostra todos os campos. O código segue o que está publicado; estes pontos confirmam-se no primeiro teste a sério:
- Eupago: nomes dos campos dentro de `payment`/`customer`, respostas do Multibanco e do Pix, e sobre o que é calculada a assinatura `X-Signature`.
- Nome do campo do NIF no pedido à Eupago (o código usa `vat`).

## O que o Carlos tem de fazer (uma vez)

### 1. Eupago
1. Pedir à Eupago as chaves de **sandbox** (testes) e ativar MB WAY, Multibanco, cartão e Bizum.
2. Ativar também Pix. A Eupago cobra na moeda de cada país (confirmado pelo Carlos): EUR, BRL, GBP e USD.
3. No backoffice: aviso (webhook 2.0) para `https://api.nutaveo.com/payments/webhook/eupago`, **sem cifra**, e copiar o segredo do webhook.

### 2. Fatura (antes de lançar)
1. Confirmar com a Eupago que o documento que envia ao cliente é uma **fatura-recibo certificada pela AT**, com NIF, e não só um comprovativo de pagamento.
2. Se não for, avisa-me e volto a ligar o Moloni.

### 3. Guardar os segredos (nunca no chat nem no Git)
Cloudflare → Workers & Pages → **nutaveo-api** → Settings → Variables and Secrets → tipo **Secret**:
- `EUPAGO_API_KEY`, `EUPAGO_WEBHOOK_SECRET`

Sem estas chaves a app funciona na mesma: a demo conta, e o botão de pagar responde "indisponível".

### 4. Lançamento
Em `apps/api/wrangler.jsonc`, mudar `EUPAGO_SANDBOX` de `"true"` para `"false"` só quando os testes no sandbox correrem bem.

## Correr no computador

```bash
pnpm --filter @nutaveo/api dev:memory   # API com base em memória e Eupago simulada
pnpm --filter @nutaveo/app dev          # app em http://localhost:5173
```
Para simular a Eupago a confirmar um pagamento: abrir `http://localhost:8787/dev/pay/<id do pagamento>`.

## API

| Rota | Para quê |
| --- | --- |
| `GET /me/billing` | Contadores da demo, assinatura, créditos e oferta do país |
| `POST /me/billing/checkout` | Começar um pagamento (`kind`, `method`, `phone`, `taxId`, `waiver`) |
| `GET /me/billing/payments` | Histórico de pagamentos |
| `GET /me/billing/payments/:id` | Estado de um pagamento (a app pergunta de 3 em 3 s) |
| `POST /payments/webhook/eupago` | Aviso da Eupago (só com assinatura válida) |

## Impostos entre países
Tratados pela contabilidade do Carlos. A app só mostra o preço de cada país (`markets.ts`).

## Fica para depois
- Gastar créditos no assistente (sessão 14) e prémios de convite.
- Ver pagamentos e reembolsos no admin.
