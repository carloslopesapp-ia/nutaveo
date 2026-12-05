/**
 * Ficha A4 da receita. Monta uma página só (cabeçalho, foto, 5 caixas, ingredientes, temperos, passos)
 * e abre a janela de impressão: aí escolhe-se "Guardar como PDF". O tamanho encolhe sozinho para caber numa folha.
 */
import { costTotals, nutrientLayout, nutrientUnit, unpricedIngredients, type AdminRecipe, type AnyNutrientKey } from "@nutaveo/domain";
import type { MessageKey } from "@nutaveo/i18n";
import { API_URL } from "@/api";

type T = (key: MessageKey, vars?: Record<string, string | number>) => string;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const keys: AnyNutrientKey[] = ["energyKcal", "proteinG", "carbsG", "fatG", "fiberG"];

/** A foto vem da API com a sessão; passa a endereço local para a página de impressão a poder ler. */
async function loadPhoto(recipe: AdminRecipe): Promise<string | null> {
  if (!recipe.hasImage) return null;
  try {
    const res = await fetch(`${API_URL}/admin/recipes/${recipe.id}/image?v=${Date.now()}`, { credentials: "include" });
    if (!res.ok) return null;
    return URL.createObjectURL(await res.blob());
  } catch {
    return null;
  }
}

/** Preço por porção em "euros equivalentes" → 1 a 4 símbolos (€ → €€€€). */
const toEuro: Record<string, number> = { EUR: 1, GBP: 1.17, USD: 0.92, BRL: 0.17 };
export function priceLevel(maxMinor: number, currency: string, servings: number): 1 | 2 | 3 | 4 {
  const perServing = (maxMinor / 100 / Math.max(1, servings)) * (toEuro[currency] ?? 1);
  return perServing <= 1.5 ? 1 : perServing <= 3 ? 2 : perServing <= 5 ? 3 : 4;
}

const svg = (body: string) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#1d6b42" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const icons = {
  servings: svg('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'),
  prep: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  cook: svg('<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>'),
  level: svg('<path d="M3 20h4v-5H3zM10 20h4V10h-4zM17 20h4V4h-4z"/>'),
  price: svg('<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18"/><path d="M7 6h1v4"/>'),
};

export function recipeSheetHtml(recipe: AdminRecipe, t: T, locale: string, photo: string | null): string {
  const nf = (n: number, max = 2) => new Intl.NumberFormat(locale, { maximumFractionDigits: max }).format(n);
  const unitLabel = (u: string) => t(`admin.rb.unit.${u}` as MessageKey).split(" (")[0];
  const measure = (qty: number, unit: string) => (unit === "qb" ? unitLabel("qb") : `${nf(qty)} ${unitLabel(unit)}`);
  const val = (v: number | null, k: AnyNutrientKey) => (v === null ? "–" : `${nf(v, v >= 100 ? 0 : v >= 10 ? 1 : 2)} ${nutrientUnit(k)}`);
  const money = (minor: number, cur: string) => new Intl.NumberFormat(locale, { style: "currency", currency: cur, maximumFractionDigits: 2 }).format(minor / 100);
  const tagName = (k: string) => recipe.tags.catalog.find((c) => c.key === k)?.names[locale as keyof (typeof recipe.tags.catalog)[number]["names"]] ?? k;
  const label = (k: AnyNutrientKey) => esc(t(`admin.rb.nut.${k}` as MessageKey));

  // ---- Faixa de dados com ícones ----
  const chip = (icon: string, lab: string, value: string, wide = false) => `<div class="chip${wide ? " wide" : ""}">${icon}<div><small>${esc(lab)}</small><strong>${value}</strong></div></div>`;
  const bars = Array.from({ length: 5 }, (_, i) => `<u class="${i < recipe.difficulty ? "on" : ""}" style="height:${6 + i * 3}px"></u>`).join("");
  const chips = [
    chip(icons.servings, t("admin.rb.pdfLblServings"), String(recipe.servings)),
    chip(icons.prep, t("admin.rb.pdfLblPrep"), recipe.prepMin ? esc(t("admin.rb.pdfMin", { n: recipe.prepMin })) : "–"),
    chip(icons.cook, t("admin.rb.pdfLblCook"), recipe.cookMin ? esc(t("admin.rb.pdfMin", { n: recipe.cookMin })) : "–"),
    chip(icons.level, t("admin.rb.pdfLblDifficulty"), `<span class="bars" title="${esc(t("admin.rb.difficulty", { n: recipe.difficulty }))}">${bars}</span>`),
  ];
  if (recipe.cost) {
    const lvl = priceLevel(recipe.cost.maxMinor, recipe.cost.currency, recipe.servings);
    const sym = new Intl.NumberFormat(locale, { style: "currency", currency: recipe.cost.currency, currencyDisplay: "narrowSymbol" }).formatToParts(1).find((x) => x.type === "currency")?.value ?? "€";
    const scale = Array.from({ length: 4 }, (_, i) => `<b class="${i < lvl ? "on" : ""}">${esc(sym)}</b>`).join("");
    const names = ["Low", "Mid", "High", "Top"];
    chips.push(chip(icons.price, `${t("admin.rb.pdfLblPrice")} · ${t(`admin.rb.pdfPrice${names[lvl - 1]}` as MessageKey)}`, `<span class="scale">${scale}</span><span class="range">${esc(money(recipe.cost.minMinor, recipe.cost.currency))} – ${esc(money(recipe.cost.maxMinor, recipe.cost.currency))}${recipe.cost.supermarket ? ` · ${esc(recipe.cost.supermarket)}` : ""}</span>`, true));
  }

  // ---- Vitaminas e minerais ----
  const micro = (group: "vitamins" | "minerals", title: string) => {
    const keys = (nutrientLayout.find((g) => g.group === group)?.keys ?? []).filter((k) => recipe.nutrition[k].total !== null);
    if (keys.length === 0) return "";
    const rows = keys.map((k) => `<tr><td>${label(k)}</td><td>${esc(val(recipe.nutrition[k].perServing, k))}</td><td>${esc(val(recipe.nutrition[k].total, k))}</td></tr>`).join("");
    return `<div class="micro"><h2>${esc(title)}</h2><table><thead><tr><th></th><th>${esc(t("admin.rb.hlPerServing"))}</th><th>${esc(t("admin.rb.hlTotal"))}</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  };
  const vitamins = micro("vitamins", t("admin.rb.pdfVitamins"));
  const minerals = micro("minerals", t("admin.rb.pdfMinerals"));

  // ---- Caixas de totais (rodapé) ----
  const boxes = keys
    .map((k) => {
      const n = recipe.nutrition[k];
      const star = n.missing > 0 && n.total !== null ? " *" : "";
      return `<div class="box"><b>${label(k)}</b><strong>${esc(val(n.total, k))}${star}</strong><small>${esc(t("admin.rb.hlTotal"))} · ${esc(val(n.perServing, k))} ${esc(t("admin.rb.hlPerServing"))}</small></div>`;
    })
    .join("");

  const ingredients = recipe.ingredients.map((i) => `<li><span>${esc(measure(i.qty, i.unit))}</span> ${esc(i.name)}${i.note ? ` <em>(${esc(i.note)})</em>` : ""}</li>`).join("");
  const seasonings = recipe.seasonings.map((s) => `<li><span>${esc(measure(s.qty, s.unit))}</span> ${esc(s.name)}</li>`).join("");
  const steps = recipe.steps.map((s) => `<li>${esc(s.text)}</li>`).join("");
  const extra = (title: string, list: { text: string }[]) => (list.length ? `<h2>${esc(title)}</h2><ul class="plain">${list.map((x) => `<li>${esc(x.text)}</li>`).join("")}</ul>` : "");
  const benefits = extra(t("admin.rb.benefits"), recipe.benefits ?? []);
  const subs = extra(t("admin.rb.subs"), recipe.substitutions ?? []);
  const tags = recipe.tags.final.map((k) => `<i>${esc(tagName(k))}</i>`).join("");

  // ---- Página 2: lista de compras (produto, quantidade, preço, supermercado) ----
  const range = (min: number, max: number, cur: string) => (min === max ? money(min, cur) : `${money(min, cur)} – ${money(max, cur)}`);
  let shopping = "";
  if (recipe.cost) {
    const cost = recipe.cost;
    const groups = new Map<string, typeof cost.sources>();
    for (const x of cost.sources) groups.set(x.store, [...(groups.get(x.store) ?? []), x]);
    const rows = (list: typeof cost.sources) =>
      list.map((x) => `<tr><td class="ck"></td><td>${esc(x.item)}</td><td>${x.grams ? esc(`${nf(x.grams)} g`) : ""}</td><td class="r">${esc(x.minMinor != null && x.maxMinor != null ? range(x.minMinor, x.maxMinor, cost.currency) : x.price)}</td></tr>`).join("");
    const blocks = [...groups.entries()]
      .map(([store, list]) => {
        const sub = costTotals(list);
        return `<h3>${esc(store)}</h3><table class="shop"><tbody>${rows(list)}${sub ? `<tr class="sub"><td></td><td colspan="2">${esc(t("admin.rb.pdfSubtotal"))}</td><td class="r">${esc(range(sub.minMinor, sub.maxMinor, cost.currency))}</td></tr>` : ""}</tbody></table>`;
      })
      .join("");
    const extra = [
      ...unpricedIngredients(recipe.ingredients, cost.sources).map((i) => `<tr><td class="ck"></td><td>${esc(i.name)}</td><td>${esc(measure(i.qty, i.unit))}</td><td class="r"></td></tr>`),
      ...recipe.seasonings.map((x) => `<tr><td class="ck"></td><td>${esc(x.name)}</td><td>${esc(measure(x.qty, x.unit))}</td><td class="r"></td></tr>`),
    ].join("");
    shopping = `<div id="list"><h1>${esc(t("admin.rb.pdfShoppingList"))}</h1><p class="desc">${esc(recipe.title)} · ${esc(t("admin.rb.pdfLblServings"))}: ${recipe.servings}</p>
<table class="shop head"><thead><tr><th class="ck"></th><th>${esc(t("admin.rb.pdfColProduct"))}</th><th>${esc(t("admin.rb.pdfColQty"))}</th><th class="r">${esc(t("admin.rb.pdfColPrice"))}</th></tr></thead></table>
${blocks}${extra ? `<h3>${esc(t("admin.rb.pdfNoPrice"))}</h3><table class="shop"><tbody>${extra}</tbody></table>` : ""}
<div class="total"><span>${esc(t("admin.rb.pdfTotalEst"))}</span><strong>${esc(range(cost.minMinor, cost.maxMinor, cost.currency))}</strong></div>
<p class="note">${esc(t("admin.rb.pdfPricesAt", { date: new Date(cost.checkedAt).toLocaleDateString(locale) }))}${cost.note ? ` · ${esc(cost.note)}` : ""}</p>
<footer><span>${esc(t("admin.rb.pdfDisclaimer"))}</span><span>Nutaveo</span></footer></div>`;
  }

  return `<!doctype html><html lang="${esc(locale)}"><head><meta charset="utf-8"><title>${esc(recipe.title)}</title><style>
@page{size:A4;margin:10mm}
*{box-sizing:border-box}
html,body{margin:0;background:#fff}
body{font:13px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#1f2a24}
#sheet{width:190mm;min-height:277mm;margin:0 auto;display:flex;flex-direction:column}
#main{flex:1}
header{display:flex;gap:14px;align-items:flex-start}
header .txt{flex:1;min-width:0}
h1{font-size:26px;line-height:1.15;margin:0 0 4px}
.desc{margin:0 0 8px;color:#4b5a52}
img.photo{width:62mm;height:46mm;object-fit:contain;border-radius:10px;background:#f3f6f4;flex:none}
.tags{margin:6px 0 0;display:flex;flex-wrap:wrap;gap:4px}
.tags i{font-style:normal;font-size:11px;padding:1px 8px;border-radius:99px;background:#e6f3ec;color:#1d6b42}
.chips{display:flex;gap:6px;margin:12px 0}
.chip{flex:1 1 0;display:flex;gap:8px;align-items:center;border:1px solid #cfe5d8;background:#f6fbf8;border-radius:12px;padding:7px 9px;min-width:0}
.chip svg{flex:none}
.chip small{display:block;font-size:9.5px;text-transform:uppercase;letter-spacing:.05em;color:#5b6b62;white-space:nowrap}
.chip strong{display:block;font-size:15px;line-height:1.2}
.bars{display:inline-flex;gap:2px;align-items:flex-end;height:20px}
.bars u{display:block;width:5px;border-radius:1px;background:#d5ddd8;text-decoration:none}
.bars u.on{background:#2f8f5b}
.scale b{font-size:15px;color:#c6d0ca;margin-right:1px}
.scale b.on{color:#2f8f5b}
.chip.wide{flex:2.2 1 0}
.range{display:block;font-size:10px;font-weight:400;line-height:1.25;color:#5b6b62}
.cols{display:grid;grid-template-columns:5fr 7fr;gap:18px}
h2{font-size:14px;margin:0 0 5px;padding-bottom:3px;border-bottom:2px solid #2f8f5b}
h2:not(:first-child){margin-top:12px}
ul,ol{margin:0;padding:0}
ul{list-style:none}
li{padding:2px 0;break-inside:avoid}
ul li span{font-weight:700;margin-right:3px}
ol{padding-left:20px}
ol li{padding:3px 0}
ul.plain li{padding:2px 0 2px 12px;position:relative}ul.plain li::before{content:"\\2022";position:absolute;left:0;color:#26582E;font-weight:700}
em{color:#6a786f}
.micros{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:14px}
.micro h2{margin-top:0!important}
.micro table{width:100%;border-collapse:collapse;font-size:11px}
.micro th{font-size:9px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:#5b6b62;text-align:right;padding:0 0 2px}
.micro td{padding:1.5px 0;border-bottom:1px solid #eef2ef}
.micro td:not(:first-child){text-align:right;font-variant-numeric:tabular-nums}
.boxes{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-top:14px}
.box{border:1px solid #bfe0cd;background:#eef8f2;border-radius:10px;padding:7px 8px;display:flex;flex-direction:column;gap:1px}
.box b{font-size:10px;text-transform:uppercase;letter-spacing:.04em;color:#1d6b42}
.box strong{font-size:18px}
.box small{font-size:10px;color:#5b6b62}
footer{margin-top:10px;padding-top:6px;border-top:1px solid #d6dfd9;font-size:10px;color:#6a786f;display:flex;justify-content:space-between;gap:10px}
#list{width:190mm;margin:0 auto;break-before:page;page-break-before:always}
#list h3{font-size:13px;margin:14px 0 4px;color:#1d6b42}
table.shop{width:100%;table-layout:fixed;border-collapse:collapse;font-size:12px}
table.shop th:nth-child(1),table.shop td:nth-child(1){width:22px}
table.shop th:nth-child(3),table.shop td:nth-child(3){width:34mm}
table.shop th:nth-child(4),table.shop td:nth-child(4){width:36mm}
table.shop th{font-size:9.5px;text-transform:uppercase;letter-spacing:.05em;color:#5b6b62;text-align:left;padding:0 0 4px;border-bottom:2px solid #2f8f5b}
table.shop td{padding:4px 0;border-bottom:1px solid #e3eae6}
table.shop .r{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
table.shop .ck{width:22px}
table.shop td.ck::before{content:"";display:inline-block;width:11px;height:11px;border:1.5px solid #2f8f5b;border-radius:3px;vertical-align:middle}
table.shop tr.sub td{font-weight:700;border-bottom:none;padding-top:6px}
#list .total{display:flex;justify-content:space-between;align-items:center;margin-top:16px;padding:10px 12px;border:1px solid #bfe0cd;background:#eef8f2;border-radius:10px}
#list .total strong{font-size:18px}
#list .note{font-size:10px;color:#6a786f;margin:6px 0 0}
@media print{html,body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style></head><body><div id="sheet"><div id="main">
<header><div class="txt"><h1>${esc(recipe.title)}</h1>${recipe.description ? `<p class="desc">${esc(recipe.description)}</p>` : ""}${tags ? `<div class="tags">${tags}</div>` : ""}</div>${photo ? `<img class="photo" src="${esc(photo)}" alt="">` : ""}</header>
<div class="chips">${chips.join("")}</div>
<div class="cols"><section><h2>${esc(t("admin.rb.ingredients"))}</h2><ul>${ingredients}</ul>${seasonings ? `<h2>${esc(t("admin.rb.seasonings"))}</h2><ul>${seasonings}</ul>` : ""}</section><section><h2>${esc(t("admin.rb.steps"))}</h2><ol>${steps}</ol>${benefits}${subs}</section></div>
${vitamins || minerals ? `<div class="micros">${vitamins}${minerals}</div>` : ""}
</div>
<div class="boxes">${boxes}</div>
<footer><span>${esc(t("admin.rb.pdfDisclaimer"))}</span><span>Nutaveo</span></footer>
</div>${shopping}</body></html>`;
}

/**
 * Se o conteúdo não couber numa folha (277 mm de altura útil), encolhe-o por igual (zoom) e alarga a folha
 * na mesma proporção, para o texto continuar a ocupar a largura toda.
 */
export function fitToPage(sheet: HTMLElement): number {
  const maxPx = (277 / 25.4) * 96;
  const apply = (zoom: number) => {
    sheet.style.width = `${190 / zoom}mm`;
    sheet.style.zoom = String(zoom);
    sheet.style.minHeight = "0"; // mede só o conteúdo (offsetHeight é sem zoom)
    const fits = sheet.offsetHeight * zoom <= maxPx * 0.985;
    sheet.style.minHeight = `${277 / zoom}mm`; // depois estica até ao fundo da folha (caixas no rodapé)
    return fits;
  };
  if (apply(1)) return 1;
  // Procura o maior zoom (entre 0,4 e 1) que ainda cabe numa folha.
  let lo = 0.4;
  let hi = 1;
  for (let i = 0; i < 9; i++) {
    const mid = (lo + hi) / 2;
    if (apply(mid)) lo = mid;
    else hi = mid;
  }
  apply(lo);
  return lo;
}

/** Abre a impressão da ficha numa moldura escondida (sem janelas extra). */
export async function printRecipeSheet(recipe: AdminRecipe, t: T, locale: string): Promise<void> {
  const photo = await loadPhoto(recipe);
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open();
  doc.write(recipeSheetHtml(recipe, t, locale, photo));
  doc.close();
  const win = frame.contentWindow!;
  const img = doc.querySelector("img");
  if (img && !img.complete) await new Promise<void>((r) => ((img.onload = img.onerror = () => r()), setTimeout(r, 4000)));
  fitToPage(doc.getElementById("sheet") as HTMLElement);
  const cleanup = () => {
    frame.remove();
    if (photo) URL.revokeObjectURL(photo);
  };
  win.addEventListener("afterprint", cleanup, { once: true });
  setTimeout(cleanup, 5 * 60_000);
  win.focus();
  win.print();
}
