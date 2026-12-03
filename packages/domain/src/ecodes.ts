/**
 * Códigos E dos aditivos (ex.: "E330", "E150a-d"). Sem dados nem textos: serve a API e a app.
 * Analogia: é o "leitor de matrículas": percebe "E 330", "e-330" ou "en:e150d" como o mesmo código,
 * e sabe que uma linha da base como "E150a-d" cobre E150A, E150B, E150C e E150D.
 */

/** Normaliza "E 330", "e-330", "E150(d)", "en:e150d" → "E330", "E150D". */
export function normalizeECode(raw: string): string | null {
  const m = raw.toUpperCase().replace(/^EN:/, "").replace(/[\s\-()]/g, "").match(/^E(\d{3,4})([A-Z]?)(I{1,3}|IV|V)?$/);
  return m ? `E${m[1]}${m[2]}` : null;
}

/** Códigos individuais que uma linha da base cobre ("E150a-d" → E150, E150A..E150D; "E306-309" → E306..E309). */
export function codesCovered(code: string): string[] {
  const m = code.toUpperCase().match(/^E(\d{3,4})([A-Z]?)(?:-(\d{3,4}|[A-Z]))?$/);
  if (!m) return [];
  const [, num, letter, to] = m;
  if (to && /^[A-Z]$/.test(to)) {
    const out = [`E${num}`];
    for (let c = letter!.charCodeAt(0); c <= to.charCodeAt(0); c++) out.push(`E${num}${String.fromCharCode(c)}`);
    return out;
  }
  if (to) {
    const out: string[] = [];
    for (let n = Number(num); n <= Number(to); n++) out.push(`E${n}`);
    return out;
  }
  return [`E${num}${letter}`];
}

/**
 * Índice código individual → linha. Uma linha com um código só (ou com letras, "E150a-d") manda sobre
 * uma linha com intervalo de números ("E1400-1450"): E1414 tem linha própria e ganha ao intervalo.
 */
export function buildECodeIndex<T extends { code: string }>(rows: readonly T[]): (code: string) => T | null {
  const index = new Map<string, T>();
  for (const row of rows) {
    const numericRange = /^E\d{3,4}[A-Z]?-\d{3,4}$/i.test(row.code);
    for (const c of codesCovered(row.code)) if (!numericRange || !index.has(c)) index.set(c, row);
  }
  return (code) => {
    const c = normalizeECode(code);
    if (!c) return null;
    return index.get(c) ?? index.get(c.replace(/[A-Z]$/, "")) ?? null;
  };
}
