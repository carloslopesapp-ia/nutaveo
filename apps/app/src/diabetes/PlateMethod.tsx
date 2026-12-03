import { useT } from "../i18n";
import type { DiabetesContent } from "@nutaveo/i18n/diabetes";

/**
 * Desenho do método do prato: metade hortícolas, um quarto proteína, um quarto hidratos, e um copo de água.
 * SVG simples com as cores do design system (sem imagens, funciona sem rede).
 */
export function PlateMethod({ labels }: { labels: DiabetesContent["plate"] }) {
  const t = useT();
  return (
    <figure className="plate-method">
      <svg viewBox="0 0 260 200" role="img" aria-label={t("diab.plate.alt")}>
        <circle cx="100" cy="100" r="92" fill="#ffffff" stroke="#e6e0d6" strokeWidth="4" />
        {/* Metade esquerda: hortícolas */}
        <path d="M100 18 A82 82 0 0 0 100 182 Z" fill="#98bb3f" />
        {/* Quarto de cima à direita: proteína */}
        <path d="M100 100 L100 18 A82 82 0 0 1 182 100 Z" fill="#c98b5a" />
        {/* Quarto de baixo à direita: hidratos */}
        <path d="M100 100 L182 100 A82 82 0 0 1 100 182 Z" fill="#e8c46a" />
        <line x1="100" y1="18" x2="100" y2="182" stroke="#ffffff" strokeWidth="3" />
        <line x1="100" y1="100" x2="182" y2="100" stroke="#ffffff" strokeWidth="3" />
        {/* Copo de água */}
        <path d="M214 60 L246 60 L240 140 L220 140 Z" fill="#e6effa" stroke="#1d5fa8" strokeWidth="3" strokeLinejoin="round" />
        <path d="M217 88 L243 88 L240 140 L220 140 Z" fill="#9cc3ec" />
      </svg>
      <figcaption>
        <ul className="plate-legend">
          <li>
            <span className="swatch" style={{ background: "#98bb3f" }} /> {labels.veg}
          </li>
          <li>
            <span className="swatch" style={{ background: "#c98b5a" }} /> {labels.protein}
          </li>
          <li>
            <span className="swatch" style={{ background: "#e8c46a" }} /> {labels.carbs}
          </li>
          <li>
            <span className="swatch" style={{ background: "#9cc3ec" }} /> {labels.water}
          </li>
        </ul>
      </figcaption>
    </figure>
  );
}
