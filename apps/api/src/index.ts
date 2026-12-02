/** api.nutaveo.com: ponto de entrada do Worker na Cloudflare. */
import { createApp } from "./app";
import { createAuth } from "./auth";
import { neonDb } from "./db/client";
import { cloudflareSender, logSender } from "./email";

type Env = {
  APP_ORIGIN: string;
  ADMIN_ORIGIN: string;
  API_ORIGIN: string;
  EMAIL_FROM: string;
  /** Segredos (Cloudflare → Workers → nutaveo-api → Settings → Variables and Secrets). */
  DATABASE_URL: string;
  BETTER_AUTH_SECRET: string;
  HEALTH_DATA_KEY: string;
  /** Ligação ao serviço de email da Cloudflare (opcional em desenvolvimento). */
  EMAIL?: SendEmail;
};

const app = createApp<Env>((env) => {
  const dev = env.API_ORIGIN.startsWith("http://localhost");
  const allowedOrigins = [env.APP_ORIGIN, env.ADMIN_ORIGIN, ...(dev ? ["http://localhost:5173", "http://localhost:5174"] : [])];
  const db = neonDb(env.DATABASE_URL);
  return {
    db,
    healthKey: env.HEALTH_DATA_KEY,
    allowedOrigins,
    auth: createAuth({
      db,
      secret: env.BETTER_AUTH_SECRET,
      baseURL: env.API_ORIGIN,
      trustedOrigins: allowedOrigins,
      sendEmail: env.EMAIL ? cloudflareSender(env.EMAIL, env.EMAIL_FROM) : logSender,
    }),
  };
});

export default app;
