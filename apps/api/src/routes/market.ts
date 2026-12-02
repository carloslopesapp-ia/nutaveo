/**
 * Módulo 2: países (rota pública, sem sessão).
 *
 * GET /market   o país de quem pede (pela Cloudflare) e a ficha dos 5 mercados.
 *
 * O país vem do cabeçalho CF-IPCountry, que a Cloudflare acrescenta sozinha.
 * Não guardamos o IP nem o país detetado: serve só para sugerir idioma e preço.
 */
import { Hono } from "hono";
import { countries, countryFromCode, defaultCountry, markets, type Country, type Market } from "@nutaveo/domain";
import type { AppEnv } from "../context";

export type MarketResponse = {
  /** País detetado, ou null se a pessoa estiver fora dos 5 mercados (ou em desenvolvimento). */
  detected: Country | null;
  /** País sugerido: o detetado, ou Portugal por defeito. */
  suggested: Country;
  markets: Market[];
};

export const market = new Hono<AppEnv>();

market.get("/", (c) => {
  const detected = countryFromCode(c.req.header("cf-ipcountry"));
  const body: MarketResponse = {
    detected,
    suggested: detected ?? defaultCountry,
    markets: countries.map((k) => markets[k]),
  };
  c.header("Cache-Control", "private, max-age=3600");
  c.header("Vary", "CF-IPCountry");
  return c.json(body);
});
