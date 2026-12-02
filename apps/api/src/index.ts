import { Hono } from "hono";
import { cors } from "hono/cors";
import { locales } from "@nutaveo/i18n";

type Bindings = {
  APP_ORIGIN: string;
  ADMIN_ORIGIN: string;
};

const app = new Hono<{ Bindings: Bindings }>();

// Só a app e o admin podem chamar a API a partir do browser.
app.use("*", (c, next) =>
  cors({
    origin: [c.env.APP_ORIGIN, c.env.ADMIN_ORIGIN, "http://localhost:5173", "http://localhost:5174"],
    credentials: true,
  })(c, next),
);

app.get("/", (c) => c.json({ name: "Nutaveo API", status: "ok" }));

// Usado pelo deploy e por monitorização para saber se a API está viva.
app.get("/health", (c) =>
  c.json({ status: "ok", locales, time: new Date().toISOString() }),
);

app.notFound((c) => c.json({ error: "not_found" }, 404));

export default app;
