import { ChevronRight } from "lucide-react";
import { hazardsForPlate, hazardsForProduct, matchHazardKeywords, type FoodTag, type HazardSlug } from "@nutaveo/domain";
import { useT } from "../i18n";
import { hazardIcon } from "./icons";
import { useOpenHazard } from "../nav";
import { useHazards } from "./useHazards";

/** "Perigos relacionados": fichas do Módulo 10 que fazem sentido para esta leitura (prato ou produto). */
export function RelatedHazards({ slugs }: { slugs: readonly HazardSlug[] }) {
  const t = useT();
  const open = useOpenHazard();
  const { content } = useHazards();
  const items = content ? slugs.map((s) => content.hazards.find((h) => h.slug === s)).filter((h) => h !== undefined) : [];
  if (items.length === 0) return null;

  return (
    <section className="related" aria-label={t("hazards.related")}>
      <h3>{t("hazards.related")}</h3>
      <p className="small">{t("hazards.related.hint")}</p>
      <ul className="related-list">
        {items.map((h) => {
          const Icon = hazardIcon(h.icon);
          return (
            <li key={h.slug}>
              <button type="button" onClick={() => open(h.slug)}>
                <span className="related-icon" aria-hidden="true">
                  <Icon size={20} strokeWidth={2} />
                </span>
                <span className="grow">{h.name}</span>
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Debaixo de um prato (Módulo 3): fichas pelas marcas dos alimentos (carne, peixe, frito...). */
export function PlateHazards({ foods }: { foods: readonly { tags: readonly FoodTag[] }[] }) {
  return <RelatedHazards slugs={hazardsForPlate(foods.map((f) => f.tags))} />;
}

/** Debaixo de um produto (Módulo 4): aditivos com ficha, validade e palavras do nome. */
export function ProductHazards({ name, additiveCodes, hasExpiry }: { name: string; additiveCodes: readonly string[]; hasExpiry: boolean }) {
  const { content } = useHazards();
  const keywordSlugs = content ? matchHazardKeywords(name, content.hazards) : [];
  return <RelatedHazards slugs={hazardsForProduct({ additiveCodes, hasExpiry, keywordSlugs })} />;
}
