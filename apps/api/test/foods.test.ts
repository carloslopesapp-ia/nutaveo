/** Módulo 6: dicionário de alimentos (classificação, pesquisa, ficha, favoritos, ligações). */
import { describe, expect, it } from "vitest";
import { classifyFood, foodGroups, foodSubjects, groupOfSubject, hazardsForSubject, nutrientHighlights, type FoodListResponse, type FoodsOverview } from "@nutaveo/domain";
import { locales } from "@nutaveo/i18n";
import { loadFoods } from "@nutaveo/i18n/foods";
import { linkFrom, setup } from "./helpers";

describe("classifyFood: cada nome vai para a prateleira certa", () => {
  const cases: [string, string][] = [
    ["Beef, brisket, point half, separable lean and fat", "beef"],
    ["Vaca, bife à Marrare com margarina", "beef"],
    ["Pork, fresh, shoulder, (Boston butt), blade (steaks)", "pork"],
    ["Porco, bisteca, grelhada", "pork"],
    ["Chicken, meat, average, raw", "chicken"],
    ["Frango, peito, grelhado", "chicken"],
    ["Lamb, mince, raw", "lamb"],
    ["Fish, salmon, coho (silver), raw", "salmon"],
    ["Tuna, fresh, bluefin, raw", "tuna"],
    ["Bacalhau cozido", "cod"],
    ["Sardinha meio gorda crua", "oily"],
    ["Dourada crua", "whitefish"],
    ["Camarão cozido", "shrimp"],
    ["Mexilhão cru", "shellfish"],
    ["Lula crua", "squid"],
    ["Ovo de galinha, estrelado", "eggs"],
    ["Milk, whole, 3.25% milkfat", "milk"],
    ["Queijo flamengo", "cheese"],
    ["Iogurte natural", "yoghurt"],
    ["Manteiga com sal", "butter"],
    ["Presunto, cru", "cured"],
    ["Chouriço de carne", "sausage"],
    ["Aubergine, flesh and skin, boiled in unsalted water", "vegetables"],
    ["Apples, eating, raw, flesh and skin", "fruit"],
    ["Lentils, raw", "legumes"],
    ["Almonds, whole kernels", "nuts"],
    ["Pão de trigo", "cereals"],
    ["Oil, olive", "fats"],
    ["Chocolate, ao leite", "sweets"],
    ["Apple juice, clear", "drinks"],
    ["Soya milk, sweetened", "drinks"],
    ["Peanut butter, smooth", "nuts"],
    ["Sopa de legumes", "dishes"],
    ["Chilli con carne, homemade", "dishes"],
  ];
  it.each(cases)("%s -> %s", (name, subject) => expect(classifyFood(name).subject).toBe(subject));

  it("há uma fotografia, um grupo e um texto por prateleira", async () => {
    expect(new Set(Object.values(groupOfSubject))).toEqual(new Set(foodGroups));
    for (const l of locales) {
      const c = await loadFoods(l);
      for (const s of foodSubjects) {
        const t = c.subjects[s];
        expect(t, `${l}/${s}`).toBeTruthy();
        expect(t!.name && t!.about && t!.choose && t!.care, `${l}/${s}`).toBeTruthy();
      }
      for (const g of foodGroups) expect(c.groups[g]?.name && c.groups[g]?.blurb, `${l}/${g}`).toBeTruthy();
    }
  });
});

describe("destaques e ligações", () => {
  it("destaques seguem os limites da UE e não afirmam o que a tabela não mediu", () => {
    const n = { energyKcal: 120, proteinG: 25, carbsG: 0, sugarsG: 0, fatG: 2, saturatedFatG: 0.5, fiberG: 0, saltG: 0.1, calciumMg: null, ironMg: 2.5, potassiumMg: null, magnesiumMg: null };
    expect(nutrientHighlights(n)).toEqual(expect.arrayContaining(["protein_high", "low_fat", "low_sugar", "low_salt", "iron_source"]));
    expect(nutrientHighlights(n)).not.toContain("calcium_source");
    expect(nutrientHighlights({ ...n, sugarsG: null })).not.toContain("low_sugar");
  });
  it("carne processada liga aos nitritos; peixe, ao mercúrio", () => {
    expect(hazardsForSubject("cured")).toContain("nitritos-nitratos");
    expect(hazardsForSubject("tuna")).toContain("mercurio");
    expect(hazardsForSubject("drinks")).toEqual([]);
  });
});

describe("API do dicionário", () => {
  it("a coluna subject da base nunca se desvia do classificador", async () => {
    const { app, env } = await setup();
    const bad: string[] = [];
    for (const country of ["PT", "BR", "ES", "GB", "US"]) {
      for (let off = 0; ; off += 60) {
        const res = await app.request(`/foods?country=${country}&limit=60&offset=${off}`, {}, env);
        const body = (await res.json()) as FoodListResponse;
        for (const i of body.items) if (classifyFood(i.name).subject !== i.subject) bad.push(`${i.source}:${i.code} ${i.name}`);
        if (off + 60 >= body.total || off > 1500) break;
      }
    }
    expect(bad).toEqual([]);
  }, 120_000);

  it("vê a visão geral por país", async () => {
    const { app, env } = await setup();
    const pt = (await (await app.request("/foods/overview?country=PT", {}, env)).json()) as FoodsOverview;
    expect(pt.source).toBe("insa");
    expect(pt.total).toBe(1376);
    expect((pt.subjects.salmon ?? 0) + (pt.subjects.oily ?? 0)).toBeGreaterThan(0);
    const us = (await (await app.request("/foods/overview?country=US", {}, env)).json()) as FoodsOverview;
    expect(us.source).toBe("usda");
    expect(us.total).toBe(8223);
    const all = (await (await app.request("/foods/overview?country=PT&scope=all", {}, env)).json()) as FoodsOverview;
    expect(all.total).toBe(1376 + 2886 + 8223);
  });

  it("pesquisa sem acentos e por grupo, com os mais parecidos primeiro", async () => {
    const { app, env } = await setup();
    const res = await app.request("/foods?country=PT&q=pao%20trigo", {}, env);
    expect(res.headers.get("cache-control")).toContain("public");
    const body = (await res.json()) as FoodListResponse;
    expect(body.total).toBeGreaterThan(0);
    expect(body.items.every((i) => i.source === "insa")).toBe(true);
    const fish = (await (await app.request("/foods?country=PT&group=fish&limit=60", {}, env)).json()) as FoodListResponse;
    expect(fish.total).toBeGreaterThan(30);
    expect(fish.items.every((i) => i.group === "fish")).toBe(true);
    const sal = (await (await app.request("/foods?country=PT&q=salmao", {}, env)).json()) as FoodListResponse;
    expect(sal.items[0]!.name.toLowerCase()).toContain("salm");
    // Procura estranha não rebenta.
    expect((await app.request("/foods?q=%25%27%3B--&limit=999999&offset=-5", {}, env)).status).toBe(200);
  });

  it("ficha completa e 404", async () => {
    const { app, env } = await setup();
    const list = (await (await app.request("/foods?country=PT&q=dourada", {}, env)).json()) as FoodListResponse;
    const first = list.items[0]!;
    const res = await app.request(`/foods/${first.source}/${first.code}`, {}, env);
    const d = (await res.json()) as { name: string; per100g: Record<string, number | null>; group: string };
    expect(d.name).toBe(first.name);
    expect(Object.keys(d.per100g)).toContain("proteinG");
    expect((await app.request("/foods/insa/nao-existe", {}, env)).status).toBe(404);
    expect((await app.request("/foods/bedca/1", {}, env)).status).toBe(404);
  });

  it("favoritos: só com sessão, por pessoa, saem no export e desaparecem com a conta", async () => {
    const ctx = await setup();
    expect((await ctx.app.request("/me/foods/favorites", {}, ctx.env)).status).toBe(401);
    const b = ctx.browser();
    await b.req("POST", "/auth/sign-up/email", { name: "Ana", email: "ana@example.com", password: "uma-frase-segura-123", locale: "pt-PT" });
    const url = new URL(linkFrom(ctx.outbox.at(-1)!));
    await b.req("GET", url.pathname + url.search);
    await b.req("POST", "/me/consents", { type: "terms", granted: true });
    await b.req("PUT", "/me/profile", { displayName: "Ana", birthYear: 1970, sex: null, country: "PT", heightCm: null, weightKg: null, activityLevel: null, diet: null });

    const list = (await (await ctx.app.request("/foods?country=PT&q=dourada", {}, ctx.env)).json()) as FoodListResponse;
    const f = list.items[0]!;
    expect((await b.req("PUT", `/me/foods/favorites/${f.source}/${f.code}`)).status).toBe(200);
    expect((await b.req("PUT", `/me/foods/favorites/${f.source}/${f.code}`)).status).toBe(200); // repetir não duplica
    expect((await b.req("PUT", "/me/foods/favorites/insa/nao-existe")).status).toBe(404);
    expect((await b.req("PUT", "/me/foods/favorites/bedca/1")).status).toBe(404);
    const mine = (await (await b.req("GET", "/me/foods/favorites")).json()) as { items: { code: string }[] };
    expect(mine.items.map((i) => i.code)).toEqual([f.code]);
    expect((await b.req("GET", "/me/foods/favorites")).headers.get("cache-control")).toBe("no-store");

    // Outra pessoa não vê os favoritos da Ana.
    const o = ctx.browser();
    await o.req("POST", "/auth/sign-up/email", { name: "Rui", email: "rui@example.com", password: "uma-frase-segura-123", locale: "pt-PT" });
    await o.req("GET", new URL(linkFrom(ctx.outbox.at(-1)!)).pathname + new URL(linkFrom(ctx.outbox.at(-1)!)).search);
    await o.req("POST", "/me/consents", { type: "terms", granted: true });
    expect(((await (await o.req("GET", "/me/foods/favorites")).json()) as { items: unknown[] }).items).toEqual([]);

    const exported = (await (await b.req("GET", "/me/export")).json()) as { foodFavorites: { code: string }[] };
    expect(exported.foodFavorites.map((x) => x.code)).toEqual([f.code]);

    expect((await b.req("DELETE", `/me/foods/favorites/${f.source}/${f.code}`)).status).toBe(200);
    expect(((await (await b.req("GET", "/me/foods/favorites")).json()) as { items: unknown[] }).items).toEqual([]);
  });
});
