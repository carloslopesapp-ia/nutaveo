/**
 * Ficha A4 da receita. Monta uma página só (cabeçalho, foto, 5 caixas, ingredientes, temperos, passos)
 * e abre a janela de impressão: aí escolhe-se "Guardar como PDF". O tamanho encolhe sozinho para caber numa folha.
 */
import { nutrientUnit, type AdminRecipe, type AnyNutrientKey } from "@nutaveo/domain";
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

export function recipeSheetHtml(recipe: AdminRecipe, t: T, locale: string, photo: string | null): string {
  const nf = (n: number, max = 2) => new Intl.NumberFormat(locale, { maximumFractionDigits: max }).format(n);
  const unitLabel = (u: string) => t(`admin.rb.unit.${u}` as MessageKey).split(" (")[0];
  const measure = (qty: number, unit: string) => (unit === "qb" ? unitLabel("qb") : `${nf(qty)} ${unitLabel(unit)}`);
  const val = (v: number | null, k: AnyNutrientKey) => (v === null ? t("admin.rb.na") : `${nf(v, v >= 100 ? 0 : 1)} ${nutrientUnit(k)}`);
  const money = (minor: number, cur: string) => new Intl.NumberFormat(locale, { style: "currency", currency: cur }).format(minor / 100);
  const tagName = (k: string) => recipe.tags.catalog.find((c) => c.key === k)?.names[locale as keyof (typeof recipe.tags.catalog)[number]["names"]] ?? k;

  const meta = [
    t("admin.rb.pdfServings", { n: recipe.servings }),
    recipe.prepMin ? t("admin.rb.pdfPrep", { n: recipe.prepMin }) : "",
    recipe.cookMin ? t("admin.rb.pdfCook", { n: recipe.cookMin }) : "",
    t("admin.rb.difficulty", { n: recipe.difficulty }),
    recipe.cost ? t("admin.rb.pdfCost", { min: money(recipe.cost.minMinor, recipe.cost.currency), max: money(recipe.cost.maxMinor, recipe.cost.currency) }) + (recipe.cost.supermarket ? ` (${recipe.cost.supermarket})` : "") : "",
  ].filter(Boolean);

  const boxes = keys
    .map((k) => {
      const n = recipe.nutrition[k];
      const star = n.missing > 0 && n.total !== null ? " *" : "";
      return `<div class="box"><b>${esc(t(`admin.rb.nut.${k}` as MessageKey))}</b><strong>${esc(val(n.total, k))}${star}</strong><small>${esc(t("admin.rb.hlTotal"))} · ${esc(val(n.perServing, k))} ${esc(t("admin.rb.hlPerServing"))}</small></div>`;
    })
    .join("");

  const ingredients = recipe.ingredients
    .map((i) => `<li><span>${esc(measure(i.qty, i.unit))}</span> ${esc(i.name)}${i.note ? ` <em>(${esc(i.note)})</em>` : ""}</li>`)
    .join("");
  const seasonings = recipe.seasonings.map((s) => `<li><span>${esc(measure(s.qty, s.unit))}</span> ${esc(s.name)}</li>`).join("");
  const steps = recipe.steps.map((s) => `<li>${esc(s.text)}</li>`).join("");
  const tags = recipe.tags.final.map((k) => `<i>${esc(tagName(k))}</i>`).join("");

  return `<!doctype html><html lang="${esc(locale)}"><head><meta charset="utf-8"><title>${esc(recipe.title)}</title><style>
@page{size:A4;margin:10mm}
*{box-sizing:border-box}
html,body{margin:0;background:#fff}
body{font:13px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#1f2a24}
#sheet{width:190mm;margin:0 auto}
header{display:flex;gap:14px;align-items:flex-start}
header .txt{flex:1;min-width:0}
h1{font-size:26px;line-height:1.15;margin:0 0 4px}
.desc{margin:0 0 8px;color:#4b5a52}
.meta{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:12px;color:#33433a}
.meta span::before{content:"•";margin-right:5px;color:#2f8f5b}
.meta span:first-child::before{content:none}
img.photo{width:62mm;height:46mm;object-fit:contain;border-radius:10px;background:#f3f6f4;flex:none}
.tags{margin:8px 0 0;display:flex;flex-wrap:wrap;gap:4px}
.tags i{font-style:normal;font-size:11px;padding:1px 8px;border-radius:99px;background:#e6f3ec;color:#1d6b42}
.boxes{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin:12px 0}
.box{border:1px solid #bfe0cd;background:#eef8f2;border-radius:10px;padding:7px 8px;display:flex;flex-direction:column;gap:1px}
.box b{font-size:10px;text-transform:uppercase;letter-spacing:.04em;color:#1d6b42}
.box strong{font-size:18px}
.box small{font-size:10px;color:#5b6b62}
.cols{display:grid;grid-template-columns:5fr 7fr;gap:18px}
h2{font-size:14px;margin:0 0 5px;padding-bottom:3px;border-bottom:2px solid #2f8f5b}
h2:not(:first-child){margin-top:12px}
ul,ol{margin:0;padding:0}
ul{list-style:none}
li{padding:2px 0;break-inside:avoid}
ul li span{font-weight:700;margin-right:3px}
ol{padding-left:20px}
ol li{padding:3px 0}
em{color:#6a786f}
footer{margin-top:12px;padding-top:6px;border-top:1px solid #d6dfd9;font-size:10px;color:#6a786f;display:flex;justify-content:space-between;gap:10px}
@media print{html,body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style></head><body><div id="sheet">
<header><div class="txt"><h1>${esc(recipe.title)}</h1>${recipe.description ? `<p class="desc">${esc(recipe.description)}</p>` : ""}<div class="meta">${meta.map((m) => `<span>${esc(m)}</span>`).join("")}</div>${tags ? `<div class="tags">${tags}</div>` : ""}</div>${photo ? `<img class="photo" src="${esc(photo)}" alt="">` : ""}</header>
<div class="boxes">${boxes}</div>
<div class="cols"><section><h2>${esc(t("admin.rb.ingredients"))}</h2><ul>${ingredients}</ul>${seasonings ? `<h2>${esc(t("admin.rb.seasonings"))}</h2><ul>${seasonings}</ul>` : ""}</section><section><h2>${esc(t("admin.rb.steps"))}</h2><ol>${steps}</ol></section></div>
<footer><span>${esc(t("admin.rb.pdfDisclaimer"))}</span><span>Nutaveo</span></footer>
</div></body></html>`;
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
  // Encolhe o conteúdo se não couber em 277 mm de altura (A4 menos as margens).
  const sheet = doc.getElementById("sheet") as HTMLElement;
  const maxPx = (277 / 25.4) * 96;
  const h = sheet.getBoundingClientRect().height;
  if (h > maxPx) sheet.style.zoom = String(Math.max(0.5, (maxPx / h) * 0.98));
  const cleanup = () => {
    frame.remove();
    if (photo) URL.revokeObjectURL(photo);
  };
  win.addEventListener("afterprint", cleanup, { once: true });
  setTimeout(cleanup, 5 * 60_000);
  win.focus();
  win.print();
}
