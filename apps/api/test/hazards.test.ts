/** Módulo 10: perigos alimentares (conteúdo nos 5 idiomas e regras de ligação aos módulos 3 e 4). */
import { describe, expect, it } from "vitest";
import {
  MAX_RELATED_HAZARDS, checklistOutcome, countries, foodTags, hazardSlugs, hazardsByAdditive, hazardsByFoodTag, hazardsForPlate, hazardsForProduct,
  isHazardSlug, matchHazardKeywords, officialAlerts,
} from "@nutaveo/domain";
import { locales } from "@nutaveo/i18n";
import { loadHazards, riskProfiles, type HazardBlock, type HazardsContent } from "@nutaveo/i18n/hazards";
import ptPT from "../../../packages/i18n/src/locales/pt-PT.json";
import { setup } from "./helpers";

const all = async () => Object.fromEntries(await Promise.all(locales.map(async (l) => [l, await loadHazards(l)]))) as Record<(typeof locales)[number], HazardsContent>;

/** Só o que não muda de idioma para idioma. */
const neutral = (c: HazardsContent) => ({
  hazards: c.hazards.map((h) => ({
    slug: h.slug, category: h.category, icon: h.icon, risk: h.risk, evidence: h.evidence, additives: h.additives ?? null,
    blocks: (h.blocks ?? []).map((b: HazardBlock) => ({
      kind: b.kind,
      size: "rows" in b ? b.rows.length : "items" in b ? b.items.length : 0,
      status: "rows" in b ? b.rows.map((r) => r.status) : null,
      colors: b.kind === "scale" ? b.items.map((i) => i.color) : null,
      tones: b.kind === "facts" ? b.items.map((i) => i.tone) : null,
      lines: b.kind === "cards" ? b.items.map((i) => i.lines.length) : null,
    })),
    counts: [h.whereFound?.length ?? 0, h.vulnerable.length, h.prevention.length, h.myths.length, h.faqs.length],
    verdicts: h.myths.map((m) => m.verdict),
  })),
  profiles: riskProfiles.map((p) => c.profiles[p].alerts.map((a) => [a.hazard, a.severity])),
  checklist: c.checklist.map((q) => [q.id, q.risk]),
});

/** Todos os textos de uma edição, para procurar vazios. */
function texts(c: HazardsContent): string[] {
  const out: string[] = [];
  for (const h of c.hazards) {
    out.push(h.name, h.summary, h.whatIs, h.risks, h.evidenceNote, ...h.keywords, ...(h.whereFound ?? []), ...h.vulnerable, ...h.prevention);
    for (const m of h.myths) out.push(m.text, m.explanation);
    for (const f of h.faqs) out.push(f.q, f.a);
    for (const b of h.blocks ?? []) {
      if (b.kind === "callout") out.push(b.text);
      else out.push(b.title);
      if (b.kind === "table") for (const r of b.rows) out.push(r.label, r.note);
      if (b.kind === "list") out.push(...b.items);
      if (b.kind === "scale") for (const i of b.items) out.push(i.label, i.note);
      if (b.kind === "facts") for (const i of b.items) out.push(i.label, i.value, i.note);
      if (b.kind === "cards") for (const i of b.items) out.push(i.title, ...i.lines.map((l) => l.text));
    }
  }
  for (const p of riskProfiles) out.push(c.profiles[p].name, ...c.profiles[p].alerts.flatMap((a) => [a.title, a.text]));
  for (const q of c.checklist) out.push(q.question, q.advice);
  return out;
}

describe("conteúdo dos perigos alimentares", () => {
  it("tem as mesmas 21 fichas, pela mesma ordem, nos 5 idiomas", async () => {
    const all5 = await all();
    for (const l of locales) expect(all5[l].hazards.map((h) => h.slug)).toEqual([...hazardSlugs]);
  });

  it("os campos que não dependem do idioma são iguais em todos", async () => {
    const all5 = await all();
    const base = neutral(all5["pt-PT"]);
    for (const l of locales) expect(neutral(all5[l])).toEqual(base);
  });

  it("não há textos vazios (só os rótulos opcionais dos cartões)", async () => {
    const all5 = await all();
    for (const l of locales) expect(texts(all5[l]).filter((x) => x.trim() === "")).toEqual([]);
  });

  it("os alertas dos perfis apontam para fichas que existem", async () => {
    const c = (await all())["pt-PT"];
    for (const p of riskProfiles) for (const a of c.profiles[p].alerts) expect(isHazardSlug(a.hazard)).toBe(true);
  });

  it("cada idioma usa as suas medidas (°F e polegadas nos EUA, só °C no resto)", async () => {
    const all5 = await all();
    const joined = (l: (typeof locales)[number]) => texts(all5[l]).join("\n");
    expect(joined("en-US")).toContain("165°F (74°C)");
    expect(joined("en-US")).toContain("1 inch");
    for (const l of ["pt-PT", "pt-BR", "es-ES", "en-GB"] as const) expect(joined(l)).not.toMatch(/°F|\binch(es)?\b/);
  });

  it("não dá doses nem limites em gramas por semana", async () => {
    const all5 = await all();
    for (const l of locales) expect(texts(all5[l]).join("\n")).not.toMatch(/\d+\s?g\s?(\/|por|per|a|⁄)\s?(semana|week|semana)/i);
  });
});

describe("ligação aos módulos 3 e 4", () => {
  it("todas as marcas dos alimentos têm entrada e só apontam para fichas válidas", () => {
    for (const tag of foodTags) {
      expect(hazardsByFoodTag[tag]).toBeDefined();
      for (const s of hazardsByFoodTag[tag]) expect(isHazardSlug(s)).toBe(true);
    }
    for (const s of Object.values(hazardsByAdditive)) expect(isHazardSlug(s)).toBe(true);
  });

  it("prato: charcutaria e peixe sugerem nitritos e mercúrio; no máximo 4", () => {
    expect(hazardsForPlate([["processed_meat"], ["fish"]])).toEqual(expect.arrayContaining(["nitritos-nitratos", "mercurio"]));
    expect(hazardsForPlate([["meat", "fried"], ["processed_meat", "egg"], ["fish", "seafood", "fruit"]]).length).toBeLessThanOrEqual(MAX_RELATED_HAZARDS);
    expect(hazardsForPlate([["legume", "whole_grain"]])).toEqual([]);
  });

  it("prato: a ficha mais repetida vem primeiro", () => {
    expect(hazardsForPlate([["fruit"], ["vegetable"], ["fish"]])[0]).toBe("pesticidas");
  });

  it("produto: os aditivos E249-E252 abrem a ficha dos nitritos e a validade só aparece com data", () => {
    expect(hazardsForProduct({ additiveCodes: ["E250"], hasExpiry: false })).toEqual(["nitritos-nitratos"]);
    expect(hazardsForProduct({ additiveCodes: ["e252"], hasExpiry: true })).toEqual(["nitritos-nitratos", "validade"]);
    expect(hazardsForProduct({ additiveCodes: ["E330"], hasExpiry: false })).toEqual([]);
  });

  it("produto: palavras inteiras no nome do produto, por idioma", async () => {
    const en = (await loadHazards("en-GB")).hazards;
    expect(matchHazardKeywords("Smoked ham sandwich", en)).toContain("nitritos-nitratos");
    expect(matchHazardKeywords("Chamomile tea", en)).not.toContain("nitritos-nitratos");
    const pt = (await loadHazards("pt-PT")).hazards;
    expect(matchHazardKeywords("", pt)).toEqual([]);
  });
});

describe("lista de verificação", () => {
  it("um 'sim' muito grave, ou dois graves, mandam deitar fora", () => {
    expect(checklistOutcome(["very_high"])).toBe("discard");
    expect(checklistOutcome(["high", "high"])).toBe("discard");
  });
  it("um grave, ou dois 'sim' quaisquer, pedem cuidado", () => {
    expect(checklistOutcome(["high"])).toBe("caution");
    expect(checklistOutcome(["medium", "medium"])).toBe("caution");
  });
  it("sem sinais (ou só um leve) fica 'aparentemente seguro'", () => {
    expect(checklistOutcome([])).toBe("ok");
    expect(checklistOutcome(["medium"])).toBe("ok");
  });
});

describe("alertas oficiais e emergência", () => {
  it("cada um dos 5 países tem entidade, endereço seguro e número de emergência", () => {
    for (const c of countries) {
      const o = officialAlerts[c];
      expect(o.url.startsWith("https://")).toBe(true);
      expect(o.authority).not.toBe("");
      expect(o.emergency).toMatch(/^\d{3}$/);
    }
  });
});

describe("textos da interface dos perigos", () => {
  it("todos os idiomas têm as mesmas chaves hazards.*", async () => {
    const base = Object.keys(ptPT).filter((k) => k.startsWith("hazards.")).sort();
    expect(base.length).toBeGreaterThan(60);
    for (const l of locales.filter((x) => x !== "pt-PT")) {
      const mod = (await import(`../../../packages/i18n/src/locales/${l}.json`)) as { default: Record<string, string> };
      expect(Object.keys(mod.default).filter((k) => k.startsWith("hazards.")).sort()).toEqual(base);
    }
  });
});

// A API não guarda o perfil de risco (dado de saúde): não existe nenhuma rota para isso.
describe("privacidade", () => {
  it("a API não tem rotas dos perigos (o perfil de risco fica só no ecrã)", async () => {
    const { app } = await setup();
    for (const path of ["/me/hazards", "/hazards", "/me/risk-profile"]) expect([401, 404]).toContain((await app.request(path, {}, {})).status);
  });
});
