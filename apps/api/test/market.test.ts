/** Módulo 2: países, idiomas, preços e medidas. */
import { describe, expect, it } from "vitest";
import { countries, countryForLocale, countryFromCode, cmToFtIn, ftInToCm, kgToLb, lbToKg, markets } from "@nutaveo/domain";
import { formatPrice, locales, missingKeys, refineLocale } from "@nutaveo/i18n";
import { setup } from "./helpers";

describe("GET /market", () => {
  it("deteta o país pela Cloudflare e sugere-o", async () => {
    const { app } = await setup();
    const res = await app.request("/market", { headers: { "CF-IPCountry": "BR" } }, {});
    expect(res.status).toBe(200);
    const body = (await res.json()) as { detected: string; suggested: string; markets: unknown[] };
    expect(body.detected).toBe("BR");
    expect(body.suggested).toBe("BR");
    expect(body.markets).toHaveLength(5);
  });

  it("fora dos 5 mercados (ou sem cabeçalho) sugere Portugal", async () => {
    const { app } = await setup();
    const fr = (await (await app.request("/market", { headers: { "CF-IPCountry": "FR" } }, {})).json()) as { detected: null; suggested: string };
    expect(fr).toMatchObject({ detected: null, suggested: "PT" });
    const none = (await (await app.request("/market", {}, {})).json()) as { suggested: string };
    expect(none.suggested).toBe("PT");
  });
});

describe("mercados", () => {
  it("cada país tem idioma, moeda e preço", () => {
    for (const c of countries) {
      const m = markets[c];
      expect(locales).toContain(m.locale);
      expect(m.yearlyPriceMinor).toBeGreaterThan(0);
      expect(countryForLocale(m.locale)).toBe(c);
    }
    expect(markets.PT.yearlyPriceMinor).toBe(4990);
    expect(markets.US.units).toBe("imperial");
  });

  it("aceita UK como GB e ignora códigos desconhecidos", () => {
    expect(countryFromCode("UK")).toBe("GB");
    expect(countryFromCode("us")).toBe("US");
    expect(countryFromCode("XX")).toBeNull();
    expect(countryFromCode(null)).toBeNull();
  });

  it("mostra o preço no formato de cada país", () => {
    expect(formatPrice("pt-PT", 4990, "EUR")).toBe("49,90 €");
    expect(formatPrice("pt-BR", 14990, "BRL")).toBe("R$ 149,90");
    expect(formatPrice("en-GB", 4299, "GBP")).toBe("£42.99");
    expect(formatPrice("en-US", 5499, "USD")).toBe("$54.99");
  });

  it("converte medidas sem perder precisão útil", () => {
    expect(cmToFtIn(178)).toEqual({ ft: 5, in: 10 });
    expect(ftInToCm(5, 10)).toBe(178);
    expect(kgToLb(70)).toBe(154.3);
    expect(lbToKg(154.3)).toBeCloseTo(70, 1);
    // Ida e volta: quem escreve 150 lb continua a ver 150 lb.
    for (const lb of [100, 150, 154.3, 200.5]) expect(kgToLb(lbToKg(lb))).toBe(lb);
  });
});

describe("idiomas", () => {
  it("nenhum idioma tem textos em falta", () => {
    for (const l of locales) expect(missingKeys(l), l).toEqual([]);
  });

  it("afina o idioma pelo país, sem trocar de língua", () => {
    expect(refineLocale("pt-PT", "pt-BR")).toBe("pt-BR");
    expect(refineLocale("en-GB", "en-US")).toBe("en-US");
    expect(refineLocale("es-ES", "en-US")).toBe("es-ES");
    expect(refineLocale("pt-PT", null)).toBe("pt-PT");
  });
});
