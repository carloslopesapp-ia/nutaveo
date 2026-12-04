/** api.nutaveo.com: ponto de entrada do Worker na Cloudflare. */
import { createApp } from "./app";
import { createAuth } from "./auth";
import { neonDb } from "./db/client";
import { cloudflareSender, logSender } from "./email";
import { eupagoProvider } from "./payments/eupago";
import { sendRenewalReminders } from "./services/billing";
import { expireOldPhotos } from "./services/plates";
import { expireOldProductPhotos } from "./services/products";
import { claudeProductVision } from "./vision/products";
import { openFoodFacts } from "./catalog/openfoodfacts";
import { claudeVision } from "./vision/claude";
import { r2Store } from "./storage/photos";
import { parseAdminEmails } from "./admin";
import { openaiImages } from "./ai/images";
import { claudeCost } from "./ai/cost";

type Env = {
  APP_ORIGIN: string;
  ADMIN_ORIGIN: string;
  API_ORIGIN: string;
  EMAIL_FROM: string;
  /** "true" enquanto se testa com as chaves de sandbox da Eupago. */
  EUPAGO_SANDBOX: string;
  /** Módulo 3: modelo de IA que lê os pratos (decisão do Carlos: claude-sonnet-5-5). */
  AI_MODEL: string;
  /** Módulo 4: modelo para tarefas simples (ler a data de validade): claude-haiku-5-5. */
  AI_MODEL_FAST: string;
  /** Segredos (Cloudflare → Workers → nutaveo-api → Settings → Variables and Secrets). */
  DATABASE_URL: string;
  BETTER_AUTH_SECRET: string;
  HEALTH_DATA_KEY: string;
  EUPAGO_API_KEY?: string;
  EUPAGO_WEBHOOK_SECRET?: string;
  ANTHROPIC_API_KEY?: string;
  /** Painel: fotos de receitas por IA (OpenAI). Sem a chave, o botão "gerar" fica desligado. */
  OPENAI_API_KEY?: string;
  /** Painel: modelo de imagem (ver wrangler.jsonc). */
  AI_IMAGE_MODEL?: string;
  /** Emails com acesso ao painel admin, separados por vírgulas (segredo). */
  ADMIN_EMAILS?: string;
  /** Fotos dos pratos (R2, jurisdição UE). */
  PLATES: R2Bucket;
  /** Ligação ao serviço de email da Cloudflare (opcional em desenvolvimento). */
  EMAIL?: SendEmail;
};

function depsFor(env: Env) {
  const dev = env.API_ORIGIN.startsWith("http://localhost");
  const allowedOrigins = [env.APP_ORIGIN, env.ADMIN_ORIGIN, ...(dev ? ["http://localhost:5173", "http://localhost:5174"] : [])];
  const db = neonDb(env.DATABASE_URL);
  return {
    db,
    healthKey: env.HEALTH_DATA_KEY,
    allowedOrigins,
    appOrigin: env.APP_ORIGIN,
    apiOrigin: env.API_ORIGIN,
    payments:
      env.EUPAGO_API_KEY && env.EUPAGO_WEBHOOK_SECRET
        ? eupagoProvider({ apiKey: env.EUPAGO_API_KEY, webhookSecret: env.EUPAGO_WEBHOOK_SECRET, sandbox: env.EUPAGO_SANDBOX !== "false" })
        : null,
    vision: env.ANTHROPIC_API_KEY ? claudeVision({ apiKey: env.ANTHROPIC_API_KEY, model: env.AI_MODEL }) : null,
    photos: r2Store(env.PLATES),
    productVision: env.ANTHROPIC_API_KEY
      ? claudeProductVision({ apiKey: env.ANTHROPIC_API_KEY, model: env.AI_MODEL, fastModel: env.AI_MODEL_FAST })
      : null,
    catalog: openFoodFacts(),
    adminEmails: parseAdminEmails(env.ADMIN_EMAILS),
    imageGen: env.OPENAI_API_KEY ? openaiImages({ apiKey: env.OPENAI_API_KEY, model: env.AI_IMAGE_MODEL ?? "gpt-image-2.5-flare" }) : null,
    costEstimator: env.ANTHROPIC_API_KEY ? claudeCost({ apiKey: env.ANTHROPIC_API_KEY, model: env.AI_MODEL }) : null,
    auth: createAuth({
      db,
      secret: env.BETTER_AUTH_SECRET,
      baseURL: env.API_ORIGIN,
      trustedOrigins: allowedOrigins,
      sendEmail: env.EMAIL ? cloudflareSender(env.EMAIL, env.EMAIL_FROM) : logSender,
    }),
  };
}

const app = createApp<Env>(depsFor);

export default {
  fetch: app.fetch,
  /** Todos os dias às 9h (UTC): lembretes de renovação (30, 7 e 1 dia antes) e fotos de pratos e produtos com mais de 30 dias. */
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    const send = env.EMAIL ? cloudflareSender(env.EMAIL, env.EMAIL_FROM) : logSender;
    const db = neonDb(env.DATABASE_URL);
    ctx.waitUntil(sendRenewalReminders(db, send, env.APP_ORIGIN).then((n) => console.log("lembretes enviados", n)));
    ctx.waitUntil(expireOldPhotos(db, r2Store(env.PLATES)).then((n) => console.log("fotos apagadas", n)));
    ctx.waitUntil(expireOldProductPhotos(db, r2Store(env.PLATES)).then((n) => console.log("fotos de produtos apagadas", n)));
  },
} satisfies ExportedHandler<Env>;
