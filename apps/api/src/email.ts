/**
 * Envio de emails (confirmação de email, recuperação da palavra-passe e lembrete de renovação).
 * Fornecedor: Cloudflare Email Service (ligação "EMAIL" no wrangler.jsonc).
 * Sem essa ligação (ex.: em testes ou no computador) o email não sai:
 * o link aparece só no registo da API.
 */
import { isLocale, t, defaultLocale, type Locale, type MessageKey } from "@nutaveo/i18n";

export type Email = { to: string; subject: string; text: string; html: string };
export type EmailSender = (email: Email) => Promise<void>;

export function cloudflareSender(binding: SendEmail, from: string): EmailSender {
  return async (email) => {
    await binding.send({ from: { name: "Nutaveo", email: from }, ...email });
  };
}

export const logSender: EmailSender = async (email) => {
  console.log(`[email não enviado: falta a ligação EMAIL] para=${email.to} assunto="${email.subject}"\n${email.text}`);
};

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

type Kind = "verify" | "reset" | "renew";

/** Monta o email no idioma do utilizador, com textos de @nutaveo/i18n. */
export function buildEmail(kind: Kind, to: string, name: string, url: string, locale: string, vars?: Record<string, string | number>): Email {
  const l: Locale = isLocale(locale) ? locale : defaultLocale;
  const k = (key: string) => t(l, `email.${kind}.${key}` as MessageKey, vars);
  const greeting = t(l, "email.greeting", { name });
  const subject = k("subject");
  const body = k("body");
  const button = k("button");
  const ignore = k("ignore");
  const footer = t(l, "disclaimer");
  const text = `${greeting}\n\n${body}\n\n${url}\n\n${ignore}\n\n— Nutaveo\n${footer}`;
  const html = `<!doctype html><html lang="${l}"><body style="font-family:system-ui,sans-serif;color:#1d2b22;max-width:520px;margin:0 auto;padding:24px">
<h1 style="color:#2e7d4f;font-size:22px">Nutaveo</h1>
<p>${escapeHtml(greeting)}</p>
<p>${escapeHtml(body)}</p>
<p><a href="${escapeHtml(url)}" style="display:inline-block;background:#2e7d4f;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">${escapeHtml(button)}</a></p>
<p style="color:#555;font-size:14px">${escapeHtml(ignore)}</p>
<p style="color:#777;font-size:12px">${escapeHtml(footer)}</p>
</body></html>`;
  return { to, subject, text, html };
}

/** Lembrete de renovação (Módulo 1): a assinatura acaba daqui a {days} dias, a {date}. */
export function buildRenewalEmail(to: string, name: string, days: number, endsAt: Date, appOrigin: string, locale: string): Email {
  const l: Locale = isLocale(locale) ? locale : defaultLocale;
  const date = new Intl.DateTimeFormat(l, { dateStyle: "long" }).format(endsAt);
  return buildEmail("renew", to, name, `${appOrigin}/?renew=1`, l, { days, date });
}
