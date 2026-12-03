/** Módulo 11: aditivos (a app lê o conteúdo de @nutaveo/i18n; a API usa a mesma base nos conselhos do Módulo 4). */
import { describe, expect, it } from "vitest";
import { additiveFunctions, additiveGroups, buildECodeIndex, codesCovered, hazardsByAdditive, normalizeECode } from "@nutaveo/domain";
import { additives, findAdditive } from "@nutaveo/domain/additives";
import { locales } from "@nutaveo/i18n";
import { additiveFoodTypes, euStatuses, hasOwnTexts, loadAdditives, usStatuses } from "@nutaveo/i18n/additives";
import locale from "../../../packages/i18n/src/locales/pt-PT.json";

const keysOf = async (l: string) => ((await import(`../../../packages/i18n/src/locales/${l}.json`)) as { default: Record<string, string> }).default;

describe("conteúdo dos aditivos", () => {
  it("tem os mesmos 133 aditivos da base do Módulo 4, pela mesma ordem", async () => {
    const c = await loadAdditives("pt-PT");
    expect(c.items.map((i) => i.code)).toEqual(additives.map((a) => a.code));
  });

  it("os campos calculados coincidem com os que a API usa nos conselhos", async () => {
    const c = await loadAdditives("pt-PT");
    c.items.forEach((i, n) => {
      const a = additives[n]!;
      expect({ code: i.code, f: i.functions, caution: i.caution, banned: i.bannedEU, groups: i.groups, vegan: i.vegan, veg: i.vegetarian, al: i.allergens, name: i.name }).toEqual({
        code: a.code, f: a.functions, caution: a.caution, banned: a.bannedEU, groups: a.groups, vegan: a.vegan, veg: a.vegetarian, al: a.allergens, name: a.name,
      });
      expect(i.whoShouldAvoid).toBe(a.text.whoShouldAvoid);
      expect(i.adverse).toBe(a.text.adverseEffects);
    });
  });

  it("só usa funções, grupos, tipos de alimento e estatutos conhecidos", async () => {
    const c = await loadAdditives("pt-PT");
    for (const i of c.items) {
      for (const f of i.functions) expect(additiveFunctions as readonly string[]).toContain(f);
      for (const g of i.groups) expect(additiveGroups as readonly string[]).toContain(g);
      for (const f of i.foodTypes) expect(additiveFoodTypes as readonly string[]).toContain(f);
      expect(euStatuses as readonly string[]).toContain(i.eu);
      expect(usStatuses as readonly string[]).toContain(i.us);
      expect(i.name.trim()).not.toBe("");
    }
  });

  it("não mostra a DDA (valor em mg/kg): a regra da Nutaveo é nunca dar doses", async () => {
    const c = await loadAdditives("pt-PT");
    expect(JSON.stringify(c)).not.toMatch(/mg\/kg/i);
  });

  it("pesquisar um código da app e da API dá a mesma linha (E150D, E307, E1414...)", async () => {
    const c = await loadAdditives("pt-PT");
    const app = buildECodeIndex(c.items);
    for (const code of ["E150d", "E150A", "E307", "E401", "E1414", "E1420", "E452", "E330", "e 250", "en:e211", "E999"]) {
      expect(app(code)?.code ?? null).toBe(findAdditive(code)?.code ?? null);
    }
    expect(app("xyz")).toBeNull();
    expect(normalizeECode("E 330")).toBe("E330");
    expect(codesCovered("E150a-d")).toEqual(["E150", "E150A", "E150B", "E150C", "E150D"]);
    expect(codesCovered("E306-309")).toEqual(["E306", "E307", "E308", "E309"]);
  });

  it("as fichas de perigo ligadas a aditivos apontam para aditivos que existem na base", async () => {
    for (const code of Object.keys(hazardsByAdditive)) expect(findAdditive(code)).not.toBeNull();
  });

  it("os 5 idiomas têm texto próprio (o pt-BR lê o pt-PT sem aviso)", () => {
    for (const l of locales) expect(hasOwnTexts(l)).toBe(true);
  });

  it("es-ES, en-GB e en-US têm os mesmos 133 aditivos, com os campos de segurança iguais ao pt-PT e sem doses", async () => {
    const neutral = ["code", "functions", "caution", "bannedEU", "groups", "vegan", "vegetarian", "allergens", "eu", "us", "foodTypes"] as const;
    const text = ["name", "category", "functionText", "foods", "adverse", "origin", "whoShouldAvoid", "allergenText", "veganNote"] as const;
    const base = await loadAdditives("pt-PT");
    expect(base.items).toHaveLength(133);
    for (const l of ["es-ES", "en-GB", "en-US"] as const) {
      const c = await loadAdditives(l);
      expect(c.items.map((i) => i.code)).toEqual(base.items.map((i) => i.code));
      expect(JSON.stringify(c)).not.toMatch(/mg\/kg/i);
      c.items.forEach((item, n) => {
        const ref = base.items[n]!;
        for (const k of neutral) expect(item[k], `${l} ${item.code} ${k}`).toEqual(ref[k]);
        for (const k of text) {
          expect(item[k] === null, `${l} ${item.code} ${k} nulo`).toBe(ref[k] === null);
          if (item[k] !== null) expect(item[k]!.trim().length, `${l} ${item.code} ${k}`).toBeGreaterThan(0);
        }
      });
    }
  });
});

describe("textos da interface dos aditivos", () => {
  it("todos os idiomas têm as mesmas chaves additives.*", async () => {
    const base = Object.keys(locale).filter((k) => k.startsWith("additives.")).sort();
    expect(base.length).toBeGreaterThan(60);
    for (const l of locales.filter((x) => x !== "pt-PT")) expect(Object.keys(await keysOf(l)).filter((k) => k.startsWith("additives.")).sort()).toEqual(base);
  });

  it("cada grupo, tipo de alimento e estatuto tem texto", () => {
    const has = (k: string) => expect(locale).toHaveProperty([k]);
    for (const g of additiveGroups) has(`additives.group.${g}`);
    for (const f of additiveFoodTypes) has(`additives.food.${f}`);
    for (const s of euStatuses) has(`additives.eu.${s}`);
    for (const s of usStatuses) has(`additives.us.${s}`);
    for (const f of additiveFunctions) has(`additive.function.${f}`);
    for (const s of ["yes", "no", "maybe"]) {
      has(`additives.vegan.${s}`);
      has(`additives.vegetarian.${s}`);
    }
  });
});
