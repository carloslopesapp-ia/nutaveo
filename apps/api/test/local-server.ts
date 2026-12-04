/**
 * API completa no computador, sem Neon: base em memória (PGlite).
 * Uso: pnpm --filter @nutaveo/api dev:memory  → http://localhost:8787
 * Os emails não saem: o link aparece aqui no terminal.
 */
import { createServer } from "node:http";
import { setup } from "./helpers";
import { memoryCatalog } from "../src/catalog/openfoodfacts";
import * as schema from "../src/db/schema";

// Módulo 4: um produto de exemplo (código 5601234567892) e duas linhas da tabela de alimentos.
const z = { energyKcal: 0, proteinG: 0, carbsG: 0, sugarsG: 0, fatG: 0, saturatedFatG: 0, fiberG: 0, saltG: 0, calciumMg: 0, ironMg: 0, potassiumMg: 0, magnesiumMg: 0 };
const catalog = memoryCatalog([
  {
    barcode: "5601234567892", name: "Bolachas de chocolate", brand: "Exemplo", quantity: "200 g", isDrink: false,
    per100g: { ...z, energyKcal: 480, proteinG: 6, carbsG: 65, sugarsG: 30, fatG: 21, saturatedFatG: 9, fiberG: 3, saltG: 0.8 },
    ingredients: "Farinha de trigo, açúcar, óleo de palma, cacau, levedante (E500), emulsionante (E322), corante E129.",
    allergens: ["gluten", "soy"], additives: ["E500", "E322", "E129"], nutriScore: "e",
  },
]);
const { app, outbox, payments, db } = await setup({ catalog, adminEmails: (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean) });
// REAL_FOODS=1 mantém as tabelas oficiais (para ver as receitas com os valores verdadeiros).
if (!process.env.REAL_FOODS) await db.delete(schema.foodComposition);
if (!process.env.REAL_FOODS) await db.insert(schema.foodComposition).values([
  { source: "cofid", code: "16-123", name: "Sardines, raw", per100g: JSON.stringify({ ...z, energyKcal: 165, proteinG: 20.6, fatG: 9.2, saturatedFatG: 2.4, saltG: 0.3, calciumMg: 49, ironMg: 1.4, potassiumMg: 330, magnesiumMg: 30 }) },
  { source: "usda", code: "15051", name: "Fish, mackerel, jack, raw", per100g: JSON.stringify({ ...z, energyKcal: 114, proteinG: 19.4, fatG: 3.5, saturatedFatG: 1, saltG: 0.2, calciumMg: 30, ironMg: 1.1, potassiumMg: 360, magnesiumMg: 28 }) },
]);
let seen = 0;

createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  // Só no computador: simula a Eupago a confirmar um pagamento. Ex.: abrir http://localhost:8787/dev/pay/pay_xxx
  const devPay = req.url?.match(/^\/dev\/pay\/(pay_\w+)(?:\?amount=(\d+))?$/);
  if (devPay) {
    const raw = JSON.stringify({ eventId: `dev-${Date.now()}`, paymentId: devPay[1], status: "paid", amountMinor: Number(devPay[2] ?? 4990) });
    const r = await app.request("/payments/webhook/fake", { method: "POST", headers: { "X-Signature": await payments.sign(raw) }, body: raw }, {});
    res.writeHead(r.status, { "content-type": "application/json" });
    res.end(await r.text());
    return;
  }
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
  const response = await app.fetch(
    new Request(`http://localhost:8787${req.url}`, { method: req.method, headers, body: req.method === "GET" || req.method === "HEAD" ? undefined : body }),
    {},
  );
  while (seen < outbox.length) {
    const m = outbox[seen++]!;
    console.log(`\n📧 Para ${m.to}: ${m.subject}\n${m.text.match(/https?:\/\/\S+/)?.[0]}\n`);
  }
  const out: Record<string, string | string[]> = {};
  response.headers.forEach((v, k) => {
    if (k !== "set-cookie") out[k] = v;
  });
  const cookies = response.headers.getSetCookie();
  if (cookies.length) out["set-cookie"] = cookies;
  res.writeHead(response.status, out);
  res.end(Buffer.from(await response.arrayBuffer()));
}).listen(8787, () => console.log("API (memória) em http://localhost:8787"));
