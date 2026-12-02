/**
 * API completa no computador, sem Neon: base em memória (PGlite).
 * Uso: pnpm --filter @nutaveo/api dev:memory  → http://localhost:8787
 * Os emails não saem: o link aparece aqui no terminal.
 */
import { createServer } from "node:http";
import { setup } from "./helpers";

const { app, outbox, payments } = await setup();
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
