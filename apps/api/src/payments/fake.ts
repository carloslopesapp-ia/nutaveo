/**
 * Fornecedor de mentira para testes e para correr no computador.
 * Os avisos são JSON assinados com HMAC, como a Eupago, para testar a mesma lógica.
 */
import type { PaymentProvider } from "./types";
import { hmacBase64, timingSafeEqual } from "./hmac";

export function fakeProvider(secret: string): PaymentProvider & { sign(body: string): Promise<string> } {
  return {
    name: "fake",
    async create(input) {
      const ref = `fake_${input.paymentId}`;
      if (input.method === "multibanco") return { providerRef: ref, multibanco: { entity: "12345", reference: "123 456 789" } };
      if (input.method === "pix") return { providerRef: ref, pix: { code: `00020126pix-${ref}` } };
      if (input.method === "card" || input.method === "bizum") return { providerRef: ref, redirectUrl: `https://pay.example/${ref}` };
      return { providerRef: ref };
    },
    async parseWebhook(rawBody, headers) {
      const sig = headers.get("X-Signature") ?? "";
      if (!timingSafeEqual(sig, await hmacBase64(secret, rawBody))) return null;
      const body = JSON.parse(rawBody) as { eventId: string; paymentId: string; status: "paid" | "failed"; amountMinor: number };
      return [body];
    },
    sign: (body) => hmacBase64(secret, body),
  };
}
