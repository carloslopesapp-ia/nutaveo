/** Módulo 12: dicas alimentares (conteúdo nos 5 idiomas e dica do dia). */
import { describe, expect, it } from "vitest";
import { isTipId, tipCategoryIds, tipIds, tipOfTheDay } from "@nutaveo/domain";
import { locales } from "@nutaveo/i18n";
import { loadTips, type TipsContent } from "@nutaveo/i18n/tips";

const all = async () => Object.fromEntries(await Promise.all(locales.map(async (l) => [l, await loadTips(l)]))) as Record<(typeof locales)[number], TipsContent>;

/** Só o que não muda de idioma para idioma. */
const neutral = (c: TipsContent) => c.tips.map((x) => [x.id, x.category, x.figure ? [x.figure.value, x.figure.unit] : null, x.tags.length]);

describe("conteúdo das dicas alimentares", () => {
  it("tem as mesmas dicas, pela mesma ordem, nos 5 idiomas", async () => {
    const all5 = await all();
    for (const l of locales) expect(all5[l].tips.map((x) => x.id)).toEqual([...tipIds]);
  });

  it("os campos que não dependem do idioma são iguais em todos", async () => {
    const all5 = await all();
    for (const l of locales) expect(neutral(all5[l])).toEqual(neutral(all5["pt-PT"]));
  });

  it("não há textos vazios e todas as categorias têm nome e dicas", async () => {
    const all5 = await all();
    for (const l of locales) {
      const c = all5[l];
      for (const x of c.tips) {
        expect([x.title, x.summary, x.body, ...x.tags, x.figure?.label ?? "x"].filter((s) => s.trim() === "")).toEqual([]);
        expect(tipCategoryIds).toContain(x.category);
        expect(isTipId(x.id)).toBe(true);
      }
      for (const id of tipCategoryIds) {
        expect(c.categories[id]?.trim()).toBeTruthy();
        expect(c.tips.some((x) => x.category === id)).toBe(true);
      }
    }
  });

  it("não traz doses nem recomendações de quantidade (regra da Nutaveo)", async () => {
    const all5 = await all();
    const dose = /\b(\d+\s?(mg|µg|mcg|ml|g)\s?(por dia|\/dia|per day|al día|diários|daily)|dose diária|daily dose|dosis diaria|ingestão diária|recommended daily)/i;
    for (const l of locales) for (const x of all5[l].tips) expect(`${x.title} ${x.summary} ${x.body}`).not.toMatch(dose);
  });

  it("cada idioma usa a sua ortografia (fiber nos EUA, fibre no Reino Unido)", async () => {
    const all5 = await all();
    const joined = (l: (typeof locales)[number]) => all5[l].tips.map((x) => `${x.title} ${x.body}`).join("\n");
    expect(joined("en-US")).toMatch(/fiber/);
    expect(joined("en-US")).not.toMatch(/fibre|colour/);
    expect(joined("en-GB")).toMatch(/fibre/);
    expect(joined("pt-BR")).toMatch(/geladeira/);
    expect(joined("pt-BR")).not.toMatch(/frigorífico|hortícolas/);
  });
});

describe("dica do dia", () => {
  it("é a mesma durante o dia e muda no dia seguinte", () => {
    const a = tipOfTheDay(new Date(2026, 11, 3, 0, 5));
    expect(tipOfTheDay(new Date(2026, 11, 3, 23, 55))).toBe(a);
    expect(tipOfTheDay(new Date(2026, 11, 4, 8, 0))).not.toBe(a);
  });

  it("percorre todas as dicas antes de repetir", () => {
    const seen = new Set<string>();
    for (let d = 0; d < tipIds.length; d++) seen.add(tipOfTheDay(new Date(2026, 0, 1 + d)));
    expect(seen.size).toBe(tipIds.length);
  });
});
