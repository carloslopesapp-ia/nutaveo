/**
 * Módulo 12: dicas alimentares.
 *
 * Analogia: um calendário de destacar folhas. Em cima a folha de hoje; por baixo o índice com todas,
 * por categoria. Cada folha tem um texto curto, às vezes um número em destaque, e botões Guardar e Partilhar.
 * Sem IA, sem API e sem dados de saúde: o conteúdo vem de @nutaveo/i18n e o que a pessoa guarda fica no aparelho.
 */
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Bookmark, BookmarkCheck, ChevronRight, Lightbulb, Share2 } from "lucide-react";
import { tipCategories, tipOfTheDay } from "@nutaveo/domain";
import type { TipEntry, TipsContent } from "@nutaveo/i18n/tips";
import { formatNumber } from "@nutaveo/i18n";
import { useLocale, useT } from "../i18n";
import { tipIcon } from "../tips/icons";
import { useSavedTips } from "../tips/saved";
import { useTips } from "../tips/useTips";

type Props = {
  /** Dica a abrir logo (vem do cartão do Início). */
  initialId: string | null;
  onClose: (() => void) | null;
};

type Filter = "all" | "saved" | string;

/** Sem acentos nem maiúsculas, para a pesquisa achar "calcio" em "Cálcio". */
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function Tips({ initialId, onClose }: Props) {
  const t = useT();
  const { content, failed } = useTips();
  const { saved, toggle } = useSavedTips();
  const [openId, setOpenId] = useState<string | null>(initialId);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [openId]);

  if (failed) return <p className="error">{t("tips.loadError")}</p>;
  if (!content) return <p className="muted">{t("common.loading")}</p>;

  const open = openId ? content.tips.find((x) => x.id === openId) : undefined;
  const back = () => (openId ? setOpenId(null) : onClose?.());
  const canBack = openId !== null || onClose !== null;

  return (
    <div className="panel tips">
      {canBack && (
        <button type="button" className="link back" onClick={back}>
          <ArrowLeft size={16} aria-hidden="true" /> {openId ? t("tips.back") : t("common.back")}
        </button>
      )}
      {open ? (
        <Detail tip={open} content={content} saved={saved.includes(open.id)} onToggle={() => toggle(open.id)} />
      ) : (
        <Index content={content} saved={saved} onToggle={toggle} onOpen={setOpenId} />
      )}
      <p className="small">{t("tips.basis")}</p>
      <p className="small">{t("tips.disclaimer")}</p>
    </div>
  );
}

function Figure({ tip }: { tip: TipEntry }) {
  const locale = useLocale();
  if (!tip.figure) return null;
  const { value, unit, label } = tip.figure;
  // "90 %" em PT/ES, "90%" em inglês; "8 g" em todos.
  const sep = unit === "%" && locale.startsWith("en") ? "" : " ";
  return (
    <p className="tip-figure">
      <strong>
        {formatNumber(locale, value)}
        {sep}
        {unit}
      </strong>
      <span>{label}</span>
    </p>
  );
}

function Index({ content, saved, onToggle, onOpen }: { content: TipsContent; saved: string[]; onToggle: (id: string) => void; onOpen: (id: string) => void }) {
  const t = useT();
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  const todayId = tipOfTheDay(new Date(), content.tips.map((x) => x.id));
  const today = content.tips.find((x) => x.id === todayId);

  const shown = useMemo(() => {
    const q = plain(query.trim());
    return content.tips.filter((tip) => {
      if (filter === "saved" && !saved.includes(tip.id)) return false;
      if (filter !== "all" && filter !== "saved" && tip.category !== filter) return false;
      if (!q) return true;
      return [tip.title, tip.summary, ...tip.tags, content.categories[tip.category] ?? ""].some((x) => plain(x).includes(q));
    });
  }, [content, filter, query, saved]);

  const filters: { id: Filter; label: string }[] = [
    { id: "all", label: t("tips.all") },
    ...tipCategories.map((c) => ({ id: c.id as Filter, label: content.categories[c.id] ?? c.id })),
    { id: "saved", label: t("tips.savedFilter") },
  ];

  return (
    <>
      <h2>{t("tips.title")}</h2>
      <p className="muted">{t("tips.intro")}</p>

      {today && (
        <button type="button" className="tip-today big" onClick={() => onOpen(today.id)}>
          <span className="related-icon" aria-hidden="true">
            <Lightbulb size={22} strokeWidth={2} />
          </span>
          <span className="grow">
            <span className="small">{t("tips.today")}</span>
            <strong>{today.title}</strong>
            <span className="small">{today.summary}</span>
            <span className="link-line">
              {t("tips.readMore")} <ChevronRight size={14} aria-hidden="true" />
            </span>
          </span>
        </button>
      )}

      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("tips.search")} aria-label={t("tips.searchLabel")} />
      <div className="chips" role="radiogroup" aria-label={t("tips.title")}>
        {filters.map((f) => (
          <label key={f.id} className={filter === f.id ? "chip on" : "chip"}>
            <input type="radio" name="tip-filter" checked={filter === f.id} onChange={() => setFilter(f.id)} />
            {f.label}
          </label>
        ))}
      </div>
      <p className="small">{t("tips.count", { n: shown.length })}</p>
      {filter === "saved" && <p className="small">{t("tips.savedNote")}</p>}

      {shown.length === 0 ? (
        <p className="muted">{filter === "saved" && !query ? t("tips.noSaved") : t("tips.empty")}</p>
      ) : (
        <ul className="haz-list tip-list">
          {shown.map((tip) => {
            const cat = tipCategories.find((c) => c.id === tip.category);
            const Icon = tipIcon(cat?.icon ?? "");
            const isSaved = saved.includes(tip.id);
            return (
              <li key={tip.id} className="tip-row">
                <button type="button" onClick={() => onOpen(tip.id)}>
                  <span className="related-icon" aria-hidden="true">
                    <Icon size={22} strokeWidth={2} />
                  </span>
                  <span className="grow">
                    <span className="tag">{content.categories[tip.category]}</span>
                    <strong>{tip.title}</strong>
                    <span className="small">{tip.summary}</span>
                  </span>
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-pressed={isSaved}
                  aria-label={isSaved ? t("tips.unsave") : t("tips.save")}
                  onClick={() => onToggle(tip.id)}
                >
                  {isSaved ? <BookmarkCheck size={20} aria-hidden="true" /> : <Bookmark size={20} aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function Detail({ tip, content, saved, onToggle }: { tip: TipEntry; content: TipsContent; saved: boolean; onToggle: () => void }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const cat = tipCategories.find((c) => c.id === tip.category);
  const Icon = tipIcon(cat?.icon ?? "");

  const share = async () => {
    const text = `${t("tips.sharePrefix")}: ${tip.title}\n${tip.summary}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: tip.title, text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // a pessoa fechou a janela de partilha: sem problema.
    }
  };

  return (
    <>
      <div className="haz-head">
        <span className="related-icon big" aria-hidden="true">
          <Icon size={28} strokeWidth={2} />
        </span>
        <div>
          <span className="tag">{content.categories[tip.category]}</span>
          <h2>{tip.title}</h2>
        </div>
      </div>
      <Figure tip={tip} />
      <p className="tip-body">{tip.body}</p>
      <ul className="tip-tags" aria-hidden="true">
        {tip.tags.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
      <div className="tip-actions">
        <button type="button" className={saved ? "btn secondary" : "btn"} aria-pressed={saved} onClick={onToggle}>
          {saved ? <BookmarkCheck size={18} aria-hidden="true" /> : <Bookmark size={18} aria-hidden="true" />} {saved ? t("tips.unsave") : t("tips.save")}
        </button>
        <button type="button" className="btn secondary" onClick={share}>
          <Share2 size={18} aria-hidden="true" /> {copied ? t("tips.shareCopied") : t("tips.share")}
        </button>
      </div>
    </>
  );
}
