/**
 * Aviso vermelho do Módulo 8 (pedido do Carlos): quem tem diabetes no perfil e lê um prato ou um produto
 * com muitos hidratos ou açúcares vê esta janela, com a cor de perigo.
 * Analogia: é o sinal "atenção, curva perigosa" na estrada. Não fecha a estrada: avisa, explica e dá ideias.
 * Sem doses, sem proibições, com fonte e o aviso de que não substitui o médico.
 */
import { useEffect, useRef, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { diabetesWarning } from "@nutaveo/domain";
import { formatNumber } from "@nutaveo/i18n";
import { useLocale, useT } from "../i18n";
import { useOpenDiabetes } from "../nav";

type AdviceLike = { code: string; level: string; params?: Record<string, string | number> };

/** Leituras cujo aviso já foi visto nesta sessão (não volta a abrir ao rever a mesma leitura). */
const seen = new Set<string>();

export function DiabetesWarning({ readingId, kind, advice }: { readingId: string; kind: "plate" | "product"; advice: readonly AdviceLike[] }) {
  const t = useT();
  const locale = useLocale();
  const openDiabetes = useOpenDiabetes();
  const warning = diabetesWarning(advice);
  const key = `${kind}:${readingId}`;
  const [open, setOpen] = useState(() => Boolean(warning) && !seen.has(key));
  const okRef = useRef<HTMLButtonElement>(null);

  const hasWarning = warning !== null;
  useEffect(() => {
    if (hasWarning && !seen.has(key)) setOpen(true);
  }, [key, hasWarning]);

  useEffect(() => {
    if (!open) return;
    seen.add(key);
    okRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, key]);

  if (!open || !warning) return null;
  const n = (v: number) => formatNumber(locale, v, 1);
  const close = () => setOpen(false);

  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal danger" role="alertdialog" aria-modal="true" aria-labelledby="diab-warn-title" aria-describedby="diab-warn-text" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <span className="modal-icon" aria-hidden="true">
            <TriangleAlert size={26} strokeWidth={2} />
          </span>
          <h2 id="diab-warn-title">{t(kind === "plate" ? "diab.warn.title.plate" : "diab.warn.title.product")}</h2>
        </div>
        <div id="diab-warn-text">
          {warning.carbsG !== null && <p>{t(kind === "plate" ? "diab.warn.carbs.plate" : "diab.warn.carbs.product", { grams: n(warning.carbsG) })}</p>}
          {warning.sugarsG !== null && <p>{t(kind === "plate" ? "diab.warn.sugars.plate" : "diab.warn.sugars.product", { grams: n(warning.sugarsG) })}</p>}
          <p>{t("diab.warn.why")}</p>
        </div>
        <strong className="modal-sub">{t("diab.warn.tipsTitle")}</strong>
        <ul className="dots">
          <li>{t(kind === "plate" ? "diab.warn.tip1.plate" : "diab.warn.tip1.product")}</li>
          <li>{t("diab.warn.tip2")}</li>
          <li>{t("diab.warn.tip3")}</li>
        </ul>
        <p className="small">{t("diab.warn.note")}</p>
        <div className="modal-actions">
          <button
            type="button"
            className="btn secondary"
            onClick={() => {
              close();
              openDiabetes(kind === "plate" ? "plate" : "labels");
            }}
          >
            {t("diab.warn.learn")}
          </button>
          <button type="button" className="btn danger" ref={okRef} onClick={close}>
            {t("diab.warn.ok")}
          </button>
        </div>
        <p className="small">{t("diab.warn.source")}</p>
      </div>
    </div>
  );
}
