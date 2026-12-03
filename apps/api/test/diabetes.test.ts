/** Módulo 8: saber de diabetes (conteúdo nos 5 idiomas, fontes e aviso vermelho). */
import { describe, expect, it } from "vitest";
import {
  adviseForPlate,
  diabetesLessonIds,
  diabetesNationalSource,
  diabetesSectionIds,
  diabetesSources,
  diabetesWarning,
  isDiabetesSourceId,
  lessonForConditions,
  markets,
} from "@nutaveo/domain";
import { adviseForProduct } from "@nutaveo/domain/additives";
import { locales } from "@nutaveo/i18n";
import { loadDiabetes, type DiabetesContent } from "@nutaveo/i18n/diabetes";

type L = (typeof locales)[number];
const all = async () => Object.fromEntries(await Promise.all(locales.map(async (l) => [l, await loadDiabetes(l)]))) as Record<L, DiabetesContent>;

/** Tudo o que é texto, para procurar palavras proibidas. */
const texts = (c: DiabetesContent) => [
  ...Object.values(c.sections),
  ...c.lessons.flatMap((l) => [l.title, l.summary, ...l.body, ...l.keyPoints]),
  ...[c.alerts.hypo, c.alerts.hyper].flatMap((a) => [a.title, a.intro, ...a.signs, ...a.actions, ...a.urgent]),
  ...Object.values(c.plate),
  ...c.myths.flatMap((m) => [m.text, m.explanation]),
  ...c.glossary.flatMap((g) => [g.term, g.text]),
];

/** Só o que não muda de idioma para idioma. */
const neutral = (c: DiabetesContent) => ({
  sections: Object.keys(c.sections).sort(),
  lessons: c.lessons.map((l) => [l.id, l.section, l.sources, l.body.length, l.keyPoints.length]),
  alerts: [c.alerts.hypo, c.alerts.hyper].map((a) => [a.sources, a.signs.length, a.actions.length, a.urgent.length]),
  myths: c.myths.map((m) => m.verdict),
  glossary: c.glossary.length,
});

describe("conteúdo do manual da diabetes", () => {
  it("tem as mesmas lições, pela mesma ordem, nos 5 idiomas", async () => {
    const a = await all();
    for (const l of locales) expect(a[l].lessons.map((x) => x.id)).toEqual([...diabetesLessonIds]);
  });

  it("os campos que não dependem do idioma são iguais em todos", async () => {
    const a = await all();
    for (const l of locales) expect(neutral(a[l])).toEqual(neutral(a["pt-PT"]));
  });

  it("não há textos vazios e cada gaveta tem lições", async () => {
    const a = await all();
    for (const l of locales) {
      expect(texts(a[l]).filter((s) => s.trim() === "")).toEqual([]);
      for (const s of diabetesSectionIds) {
        expect(a[l].sections[s]?.trim()).toBeTruthy();
        expect(a[l].lessons.some((x) => x.section === s)).toBe(true);
      }
    }
  });

  it("cada lição e cada alerta mostra pelo menos uma fonte oficial conhecida", async () => {
    const c = await loadDiabetes("pt-PT");
    for (const x of [...c.lessons, c.alerts.hypo, c.alerts.hyper]) {
      expect(x.sources.length).toBeGreaterThan(0);
      for (const s of x.sources) expect(isDiabetesSourceId(s)).toBe(true);
    }
    for (const s of Object.values(diabetesSources)) expect(s.url).toMatch(/^https:\/\//);
    for (const country of Object.keys(markets)) expect(isDiabetesSourceId(diabetesNationalSource[country as keyof typeof markets])).toBe(true);
  });

  it("não indica doses de insulina nem de medicamentos (regra da Nutaveo)", async () => {
    const a = await all();
    const dose = /\b\d+([.,]\d+)?\s?(u|ui|iu|unidades|unidad(es)?|units?|mg|ml)\b(?!\/dl)|\b(tome|toma|take|aplique|inject|injete|inyecte)\b[^.]{0,30}\b(unidades|unidades|units)\b/i;
    for (const l of locales) for (const s of texts(a[l])) expect(s).not.toMatch(dose);
  });

  it("os alertas urgentes usam o número de emergência do país (nunca um número escrito à mão)", async () => {
    const a = await all();
    for (const l of locales) {
      const urgent = [...a[l].alerts.hypo.urgent, ...a[l].alerts.hyper.urgent];
      expect(urgent.some((s) => s.includes("{emergency}"))).toBe(true);
      expect(urgent.join(" ")).not.toMatch(/\b(112|192|999|911)\b/);
    }
  });

  it("usa as unidades de glicemia de cada país (mmol/L no Reino Unido, mg/dL nos outros)", async () => {
    const a = await all();
    expect(a["en-GB"].alerts.hypo.intro).toMatch(/mmol\/L/);
    for (const l of ["pt-PT", "pt-BR", "es-ES", "en-US"] as const) expect(a[l].alerts.hypo.intro).toMatch(/mg\/dL/);
  });

  it("cada idioma usa a sua ortografia", async () => {
    const a = await all();
    const joined = (l: L) => texts(a[l]).join("\n");
    expect(joined("en-US")).toMatch(/fiber/);
    expect(joined("en-US")).not.toMatch(/fibre|glycaemic|haemoglobin|A&E/);
    expect(joined("en-GB")).toMatch(/fibre/);
    expect(joined("pt-BR")).toMatch(/carboidratos/);
    expect(joined("pt-BR")).not.toMatch(/hortícolas|\bsumo|equipa\b|\ba diabetes\b/);
    expect(joined("pt-PT")).not.toMatch(/carboidrato|\bsuco\b|equipe/);
    expect(joined("es-ES")).toMatch(/zumo/);
  });
});

describe("lição sugerida pelo perfil", () => {
  it("escolhe a lição do tipo de diabetes e ignora o resto", () => {
    expect(lessonForConditions(["hypertension", "diabetes_type2"])).toBe("type-2");
    expect(lessonForConditions(["prediabetes"])).toBe("prediabetes");
    expect(lessonForConditions(["celiac_disease"])).toBeNull();
    expect(lessonForConditions([])).toBeNull();
  });
});

describe("aviso vermelho (prato ou produto com diabetes no perfil)", () => {
  const food = (carbsG: number, sugarsG: number) => ({
    name: "Arroz doce",
    grams: 300,
    allergens: [],
    tags: [],
    nutrients: { energyKcal: 500, proteinG: 10, carbsG, sugarsG, fatG: 10, saturatedFatG: 3, fiberG: 2, saltG: 0.5, calciumMg: 0, ironMg: 0, potassiumMg: 0, magnesiumMg: 0 },
  });

  it("aparece num prato com muitos hidratos quando o perfil tem diabetes", () => {
    const advice = adviseForPlate({ analysis: { foods: [food(90, 40)], confidence: "high" } as never, diet: null, health: { conditions: ["diabetes_type2"], allergies: [] } });
    expect(diabetesWarning(advice)).toEqual({ carbsG: 90, sugarsG: 40 });
  });

  it("não aparece sem diabetes no perfil nem sem consentimento", () => {
    const plate = { foods: [food(90, 40)], confidence: "high" } as never;
    expect(diabetesWarning(adviseForPlate({ analysis: plate, diet: null, health: { conditions: ["hypertension"], allergies: [] } }))).toBeNull();
    expect(diabetesWarning(adviseForPlate({ analysis: plate, diet: null, health: null }))).toBeNull();
  });

  it("não aparece num prato equilibrado", () => {
    const advice = adviseForPlate({ analysis: { foods: [food(40, 5)], confidence: "high" } as never, diet: null, health: { conditions: ["diabetes_type1"], allergies: [] } });
    expect(diabetesWarning(advice)).toBeNull();
  });

  it("aparece num produto com muito açúcar (semáforo vermelho), não numa maçã", () => {
    const per100 = (carbsG: number, sugarsG: number) => ({ energyKcal: 400, proteinG: 5, carbsG, sugarsG, fatG: 10, saturatedFatG: 5, fiberG: 1, saltG: 0.2, calciumMg: 0, ironMg: 0, potassiumMg: 0, magnesiumMg: 0 });
    const health = { conditions: ["diabetes_type2" as const], allergies: [] };
    const biscuit = adviseForProduct({ per100: per100(70, 35), isDrink: false, allergens: [], additives: [], diet: null, health });
    expect(diabetesWarning(biscuit)?.sugarsG).toBe(35);
    const apple = adviseForProduct({ per100: { ...per100(14, 10), energyKcal: 52, fatG: 0.2, saturatedFatG: 0 }, isDrink: false, allergens: [], additives: [], diet: null, health });
    expect(diabetesWarning(apple)).toBeNull();
  });
});
