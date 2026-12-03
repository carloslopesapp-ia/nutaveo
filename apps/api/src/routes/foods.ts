/**
 * Módulo 6: dicionário de alimentos.
 *
 * Analogia: uma biblioteca aberta (qualquer pessoa pode consultar) com uma gaveta pessoal (os favoritos).
 * Os alimentos vêm das tabelas oficiais já carregadas (Módulo 4); não há IA nem custos.
 *
 * GET    /foods/overview?country=PT&scope=own|all      quantos alimentos há em cada prateleira
 * GET    /foods?country=PT&scope=&q=&group=&limit=&offset=   procura/lista (uma página)
 * GET    /foods/:source/:code                          a ficha completa de um alimento
 *
 * GET    /me/foods/favorites                           favoritos da pessoa
 * PUT    /me/foods/favorites/:source/:code             marca com o coração
 * DELETE /me/foods/favorites/:source/:code             tira o coração
 *
 * Os dados são públicos e iguais para todos, por isso podem ficar em cache; os favoritos nunca.
 */
import { Hono } from "hono";
import { and, asc, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import {
  DICTIONARY_LIMITS, LICENSED_FOOD_TABLES, classifyFood, foodGroups, foodSubjects, foodTablesFor, groupOfSubject, isCountry, officialFoodTable, plainFoodText,
  type Country, type FoodDetail, type FoodGroup, type FoodListItem, type FoodListResponse, type FoodSubject, type FoodTableSource, type FoodsOverview, type PartialNutrients,
} from "@nutaveo/domain";
import type { AppEnv } from "../context";
import { schema } from "../db/client";
import { requireSession } from "../session";

const { foodComposition, foodFavorite } = schema;

export const foods = new Hono<AppEnv>();
export const foodFavorites = new Hono<AppEnv>();
foodFavorites.use("*", requireSession);

const MAX_FAVORITES = 500;

/** Nome sem acentos nem maiúsculas, feito na própria base de dados (funciona no Neon e nos testes). */
const plainName = sql`translate(lower(${foodComposition.name}), 'áàâãäåéèêëíìîïóòôõöúùûüçñ', 'aaaaaaeeeeiiiiooooouuuucn')`;

const isSource = (v: string): v is FoodTableSource => (LICENSED_FOOD_TABLES as readonly string[]).includes(v);
const subjectsOf = (g: FoodGroup): FoodSubject[] => foodSubjects.filter((s) => groupOfSubject[s] === g);

/** Que tabelas mostrar: só a do país (nomes na língua dele) ou também CoFID e USDA. */
function sourcesFor(country: Country, scope: string | undefined): FoodTableSource[] {
  return scope === "all" ? foodTablesFor(country) : [officialFoodTable[country]];
}

function parseCountry(v: string | undefined): Country {
  return isCountry(v) ? v : "PT";
}

type Row = typeof foodComposition.$inferSelect;
const rowGroup = (r: Row) => groupOfSubject[(foodSubjects as readonly string[]).includes(r.subject) ? (r.subject as FoodSubject) : "other"];
const rowSubject = (r: Row): FoodSubject => ((foodSubjects as readonly string[]).includes(r.subject) ? (r.subject as FoodSubject) : "other");

function toItem(r: Row): FoodListItem {
  const n = JSON.parse(r.per100g) as PartialNutrients;
  return {
    source: r.source as FoodTableSource,
    code: r.code,
    name: r.name,
    subject: rowSubject(r),
    group: rowGroup(r),
    energyKcal: n.energyKcal ?? null,
    proteinG: n.proteinG ?? null,
    carbsG: n.carbsG ?? null,
    fatG: n.fatG ?? null,
  };
}

foods.use("*", async (c, next) => {
  await next();
  if (c.res.ok) c.header("Cache-Control", "public, max-age=3600");
});

foods.get("/overview", async (c) => {
  const country = parseCountry(c.req.query("country"));
  const sources = sourcesFor(country, c.req.query("scope"));
  const rows = await c.var.db
    .select({ subject: foodComposition.subject, n: sql<number>`count(*)::int` })
    .from(foodComposition)
    .where(inArray(foodComposition.source, sources))
    .groupBy(foodComposition.subject);
  const subjects: FoodsOverview["subjects"] = {};
  let total = 0;
  for (const r of rows) {
    if (!(foodSubjects as readonly string[]).includes(r.subject)) continue;
    subjects[r.subject as FoodSubject] = Number(r.n);
    total += Number(r.n);
  }
  const body: FoodsOverview = { source: sources[0]!, total, subjects };
  return c.json(body);
});

foods.get("/", async (c) => {
  const country = parseCountry(c.req.query("country"));
  const sources = sourcesFor(country, c.req.query("scope"));
  const group = c.req.query("group");
  const subject = c.req.query("subject");
  const q = plainFoodText((c.req.query("q") ?? "").slice(0, DICTIONARY_LIMITS.maxQuery));
  const limit = Math.min(Math.max(Number(c.req.query("limit")) || DICTIONARY_LIMITS.pageSize, 1), DICTIONARY_LIMITS.maxPageSize);
  const offset = Math.max(Number(c.req.query("offset")) || 0, 0);

  const where: SQL[] = [inArray(foodComposition.source, sources)];
  if (subject && (foodSubjects as readonly string[]).includes(subject)) where.push(eq(foodComposition.subject, subject));
  else if (group && (foodGroups as readonly string[]).includes(group)) where.push(inArray(foodComposition.subject, subjectsOf(group as FoodGroup)));
  const words = q.split(" ").filter(Boolean).slice(0, 6);
  for (const w of words) where.push(sql`${plainName} like ${`%${w}%`}`);

  const cond = and(...where);
  const [{ n } = { n: 0 }] = await c.var.db.select({ n: sql<number>`count(*)::int` }).from(foodComposition).where(cond);
  const order: SQL[] = [];
  // Quem começa pela palavra pesquisada primeiro; depois os nomes mais curtos (o alimento "puro" antes das receitas).
  if (words[0]) order.push(sql`case when ${plainName} like ${`${words[0]}%`} then 0 else 1 end`);
  order.push(sql`length(${foodComposition.name})`, asc(foodComposition.name));
  const rows = await c.var.db.select().from(foodComposition).where(cond).orderBy(...order).limit(limit).offset(offset);
  const body: FoodListResponse = { items: rows.map(toItem), total: Number(n), offset };
  return c.json(body);
});

foods.get("/:source/:code", async (c) => {
  const source = c.req.param("source");
  if (!isSource(source)) return c.json({ error: "not_found" }, 404);
  const [r] = await c.var.db
    .select()
    .from(foodComposition)
    .where(and(eq(foodComposition.source, source), eq(foodComposition.code, c.req.param("code"))));
  if (!r) return c.json({ error: "not_found" }, 404);
  const body: FoodDetail = {
    source,
    code: r.code,
    name: r.name,
    subject: rowSubject(r),
    group: rowGroup(r),
    per100g: JSON.parse(r.per100g) as PartialNutrients,
  };
  return c.json(body);
});

// ---------- Favoritos ----------

foodFavorites.get("/", async (c) => {
  const userId = c.var.userId;
  const rows = await c.var.db
    .select({ food: foodComposition })
    .from(foodFavorite)
    .innerJoin(foodComposition, and(eq(foodComposition.source, foodFavorite.source), eq(foodComposition.code, foodFavorite.code)))
    .where(eq(foodFavorite.userId, userId))
    .orderBy(desc(foodFavorite.createdAt));
  return c.json({ items: rows.map((r) => toItem(r.food)) });
});

foodFavorites.put("/:source/:code", async (c) => {
  const userId = c.var.userId;
  const source = c.req.param("source");
  const code = c.req.param("code");
  if (!isSource(source)) return c.json({ error: "not_found" }, 404);
  const [exists] = await c.var.db.select({ id: foodComposition.id }).from(foodComposition).where(and(eq(foodComposition.source, source), eq(foodComposition.code, code)));
  if (!exists) return c.json({ error: "not_found" }, 404);
  const [{ n } = { n: 0 }] = await c.var.db.select({ n: sql<number>`count(*)::int` }).from(foodFavorite).where(eq(foodFavorite.userId, userId));
  if (Number(n) >= MAX_FAVORITES) return c.json({ error: "limit_reached" }, 409);
  await c.var.db.insert(foodFavorite).values({ userId, source, code }).onConflictDoNothing();
  return c.json({ ok: true });
});

foodFavorites.delete("/:source/:code", async (c) => {
  await c.var.db
    .delete(foodFavorite)
    .where(and(eq(foodFavorite.userId, c.var.userId), eq(foodFavorite.source, c.req.param("source")), eq(foodFavorite.code, c.req.param("code"))));
  return c.json({ ok: true });
});

/** Usado pelos testes: confirma que a coluna "subject" nunca se desvia de classifyFood(). */
export const subjectOf = (name: string) => classifyFood(name).subject;
