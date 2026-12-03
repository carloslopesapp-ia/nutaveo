/**
 * Módulo 10: perigos alimentares.
 *
 * Analogia: uma biblioteca de 21 fichas. Na entrada há uma pesquisa e quatro ferramentas
 * (lista "posso comer isto?", perfis de risco, mitos, alertas oficiais); cada ficha explica
 * o que é, onde aparece, quem tem mais risco e como evitar.
 *
 * Privacidade: o perfil de risco (grávida, imunodeprimido...) é dado de saúde. Fica só na memória
 * deste ecrã: não vai para a API nem para o telemóvel.
 * Todo o texto vem de @nutaveo/i18n (interface) e das fichas por idioma (conteúdo).
 */
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft, Check, ChevronRight, CircleCheck, ExternalLink, Info, ListChecks, Phone, Quote, RotateCcw, ShieldAlert, TriangleAlert, Users,
  type LucideIcon,
} from "lucide-react";
import { checklistOutcome, officialAlerts, type ChecklistOutcome, type Country } from "@nutaveo/domain";
import type { HazardBlock, HazardCategory, HazardEntry, HazardsContent, Level, RiskProfile } from "@nutaveo/i18n/hazards";
import { riskProfiles } from "@nutaveo/i18n/hazards";
import { useLocale, useT } from "../i18n";
import { hazardIcon } from "../hazards/icons";
import { useHazards } from "../hazards/useHazards";
import { useOpenAdditive } from "../nav";

type Tool = "checklist" | "profiles" | "myths" | "official";
type Route = { name: "list" } | { name: "detail"; slug: string } | { name: "tool"; tool: Tool };

type Props = {
  country: Country | null;
  /** Ficha a abrir logo (vem de um prato ou de um produto). */
  initialSlug: string | null;
  /** Só quando se chegou aqui vindo de outro módulo: volta à leitura. */
  onClose: (() => void) | null;
};

const localeCountry = { "pt-PT": "PT", "pt-BR": "BR", "es-ES": "ES", "en-GB": "GB", "en-US": "US" } as const satisfies Record<string, Country>;

/** Sem acentos nem maiúsculas, para a pesquisa achar "pao" em "Pão". */
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const categories: ("all" | HazardCategory)[] = ["all", "biological", "chemical", "guide"];

export function Hazards({ country, initialSlug, onClose }: Props) {
  const t = useT();
  const { content, failed } = useHazards();
  const [stack, setStack] = useState<Route[]>([initialSlug ? { name: "detail", slug: initialSlug } : { name: "list" }]);
  const route = stack[stack.length - 1]!;

  const go = (r: Route) => setStack((s) => [...s, r]);
  const back = () => {
    if (stack.length > 1) setStack((s) => s.slice(0, -1));
    else onClose?.();
  };
  const canBack = stack.length > 1 || onClose !== null;
  const backLabel = stack.length === 1 && onClose ? t("common.back") : t("hazards.back");

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [route]);

  if (failed) return <p className="error">{t("hazards.loadError")}</p>;
  if (!content) return <p className="muted">{t("common.loading")}</p>;

  const openDetail = (slug: string) => go({ name: "detail", slug });
  const detail = route.name === "detail" ? content.hazards.find((h) => h.slug === route.slug) : undefined;

  return (
    <div className="panel hazards">
      {canBack && (
        <button type="button" className="link back" onClick={back}>
          <ArrowLeft size={16} aria-hidden="true" /> {backLabel}
        </button>
      )}
      {route.name === "list" && <List content={content} onOpen={openDetail} onTool={(tool) => go({ name: "tool", tool })} />}
      {route.name === "detail" && (detail ? <Detail hazard={detail} /> : <p className="muted">{t("hazards.empty")}</p>)}
      {route.name === "tool" && route.tool === "checklist" && <Checklist content={content} />}
      {route.name === "tool" && route.tool === "profiles" && <Profiles content={content} onOpen={openDetail} />}
      {route.name === "tool" && route.tool === "myths" && <Myths content={content} onOpen={openDetail} />}
      {route.name === "tool" && route.tool === "official" && <Official country={country} />}
      <p className="small">{t("hazards.disclaimer")}</p>
    </div>
  );
}

// ---------- Lista de fichas ----------

const tools: { id: Tool; icon: LucideIcon; title: "hazards.tool.checklist" | "hazards.tool.profiles" | "hazards.tool.myths" | "hazards.tool.official"; sub: "hazards.tool.checklist.sub" | "hazards.tool.profiles.sub" | "hazards.tool.myths.sub" | "hazards.tool.official.sub" }[] = [
  { id: "checklist", icon: ListChecks, title: "hazards.tool.checklist", sub: "hazards.tool.checklist.sub" },
  { id: "profiles", icon: Users, title: "hazards.tool.profiles", sub: "hazards.tool.profiles.sub" },
  { id: "myths", icon: Quote, title: "hazards.tool.myths", sub: "hazards.tool.myths.sub" },
  { id: "official", icon: Phone, title: "hazards.tool.official", sub: "hazards.tool.official.sub" },
];

function List({ content, onOpen, onTool }: { content: HazardsContent; onOpen: (slug: string) => void; onTool: (tool: Tool) => void }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"all" | HazardCategory>("all");

  const shown = useMemo(() => {
    const q = plain(query.trim());
    return content.hazards.filter((h) => {
      if (category !== "all" && h.category !== category) return false;
      if (!q) return true;
      return [h.name, h.summary, ...h.keywords].some((x) => plain(x).includes(q));
    });
  }, [content, query, category]);

  return (
    <>
      <h2>{t("hazards.title")}</h2>
      <p className="muted">{t("hazards.intro")}</p>

      <h3>{t("hazards.tools")}</h3>
      <ul className="tool-list">
        {tools.map(({ id, icon: Icon, title, sub }) => (
          <li key={id}>
            <button type="button" onClick={() => onTool(id)}>
              <span className="related-icon" aria-hidden="true">
                <Icon size={20} strokeWidth={2} />
              </span>
              <span className="grow">
                <strong>{t(title)}</strong>
                <span className="small">{t(sub)}</span>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>

      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("hazards.search")} aria-label={t("hazards.search.label")} />
      <div className="chips" role="radiogroup" aria-label={t("hazards.title")}>
        {categories.map((c) => (
          <label key={c} className={category === c ? "chip on" : "chip"}>
            <input type="radio" name="hazard-category" checked={category === c} onChange={() => setCategory(c)} />
            {t(`hazards.filter.${c}`)}
          </label>
        ))}
      </div>
      <p className="small">{t("hazards.count", { n: shown.length })}</p>

      {shown.length === 0 ? (
        <p className="muted">{t("hazards.empty")}</p>
      ) : (
        <ul className="haz-list">
          {shown.map((h) => {
            const Icon = hazardIcon(h.icon);
            return (
              <li key={h.slug}>
                <button type="button" onClick={() => onOpen(h.slug)}>
                  <span className="related-icon" aria-hidden="true">
                    <Icon size={22} strokeWidth={2} />
                  </span>
                  <span className="grow">
                    <strong>{h.name}</strong>
                    <span className="small">{h.summary}</span>
                  </span>
                  <span className={`badge risk-${h.risk}`}>{t(`hazards.level.${h.risk}`)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

// ---------- Ficha ----------

function Meter({ label, level, value, tone }: { label: string; level: Level; value: string; tone: "risk" | "evidence" }) {
  return (
    <div className="meter-row">
      <span className="meter-label">{label}</span>
      <span className={`meter ${tone}-${level}`} role="img" aria-label={`${label}: ${value}`}>
        {[1, 2, 3, 4, 5].map((i) => (
          <span key={i} className={i <= level ? "seg-on" : undefined} />
        ))}
      </span>
      <span className="meter-value">{value}</span>
    </div>
  );
}

function Detail({ hazard: h }: { hazard: HazardEntry }) {
  const t = useT();
  const openAdditive = useOpenAdditive();
  const Icon = hazardIcon(h.icon);

  return (
    <>
      <div className="haz-head">
        <span className="related-icon big" aria-hidden="true">
          <Icon size={28} strokeWidth={2} />
        </span>
        <div>
          <span className="tag">{t(`hazards.filter.${h.category}`)}</span>
          <h2>{h.name}</h2>
        </div>
      </div>
      <p className="muted">{h.summary}</p>

      <div className="box meters">
        <Meter label={t("hazards.risk")} level={h.risk} value={t(`hazards.level.${h.risk}`)} tone="risk" />
        <Meter label={t("hazards.evidence")} level={h.evidence} value={t(`hazards.evidenceLevel.${h.evidence}`)} tone="evidence" />
      </div>

      <h3>{t("hazards.section.whatIs")}</h3>
      <p>{h.whatIs}</p>

      {h.whereFound && h.whereFound.length > 0 && (
        <>
          <h3>{t("hazards.section.whereFound")}</h3>
          <ul className="dots">
            {h.whereFound.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </>
      )}

      {h.blocks?.map((b, i) => <Block key={i} block={b} />)}

      <h3>{t("hazards.section.risks")}</h3>
      <p>{h.risks}</p>

      {h.vulnerable.length > 0 && (
        <>
          <h3>{t("hazards.section.vulnerable")}</h3>
          <ul className="dots">
            {h.vulnerable.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </>
      )}

      {h.prevention.length > 0 && (
        <>
          <h3>{t("hazards.section.prevention")}</h3>
          <ul className="benefits">
            {h.prevention.map((x) => (
              <li key={x}>
                <Check size={18} aria-hidden="true" />
                <span>{x}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {h.additives && h.additives.length > 0 && (
        <>
          <h3>{t("hazards.additives")}</h3>
          <p className="codes">
            {h.additives.map((c) => (
              <button key={c} type="button" className="badge code-link" onClick={() => openAdditive(c)}>
                {c}
              </button>
            ))}
          </p>
        </>
      )}

      {h.myths.length > 0 && (
        <>
          <h3>{t("hazards.section.myths")}</h3>
          <ul className="myths">
            {h.myths.map((m) => (
              <li key={m.text} className={`verdict-${m.verdict}`}>
                <span className="badge">{t(`hazards.verdict.${m.verdict}`)}</span>
                <strong>{m.text}</strong>
                <span>{m.explanation}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {h.faqs.length > 0 && (
        <>
          <h3>{t("hazards.section.faqs")}</h3>
          {h.faqs.map((f) => (
            <details key={f.q} className="ingredients">
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </>
      )}

      <h3>{t("hazards.section.evidence")}</h3>
      <p className="info">{h.evidenceNote}</p>
    </>
  );
}

function Block({ block }: { block: HazardBlock }) {
  const t = useT();
  switch (block.kind) {
    case "table":
      return (
        <>
          <h3>{block.title}</h3>
          <ul className="rows">
            {block.rows.map((r) => (
              <li key={r.label}>
                <span className="grow">
                  <strong>{r.label}</strong>
                  <span className="small">{r.note}</span>
                </span>
                <span className={`badge st-${r.status}`}>{t(`hazards.status.${r.status}`)}</span>
              </li>
            ))}
          </ul>
        </>
      );
    case "cards":
      return (
        <>
          <h3>{block.title}</h3>
          {block.items.map((c) => (
            <div key={c.title} className="box hz-card">
              <strong className="hz-card-title">{c.title}</strong>
              {c.lines.map((l, i) => (
                <p key={i}>
                  {l.label && <span className="hz-label">{l.label}</span>}
                  {l.text}
                </p>
              ))}
            </div>
          ))}
        </>
      );
    case "list":
      return (
        <>
          <h3>{block.title}</h3>
          <ul className="benefits">
            {block.items.map((x) => (
              <li key={x}>
                <Check size={18} aria-hidden="true" />
                <span>{x}</span>
              </li>
            ))}
          </ul>
        </>
      );
    case "scale":
      return (
        <>
          <h3>{block.title}</h3>
          <ul className="scale">
            {block.items.map((x) => (
              <li key={x.label}>
                <span className="swatch" style={{ background: x.color }} aria-hidden="true" />
                <span className="grow">{x.label}</span>
                <span className="small">{x.note}</span>
              </li>
            ))}
          </ul>
        </>
      );
    case "facts":
      return (
        <>
          <h3>{block.title}</h3>
          <ul className="facts">
            {block.items.map((x) => (
              <li key={x.label} className={`tone-${x.tone}`}>
                <span className="small">{x.label}</span>
                <strong>{x.value}</strong>
                <span className="small">{x.note}</span>
              </li>
            ))}
          </ul>
        </>
      );
    case "callout":
      return (
        <ul className="advice">
          <li className="advice-attention">
            <TriangleAlert size={20} aria-hidden="true" />
            <span>{block.text}</span>
          </li>
        </ul>
      );
  }
}

// ---------- Ferramenta: "Posso comer isto?" ----------

const outcomeIcon: Record<ChecklistOutcome, LucideIcon> = { discard: ShieldAlert, caution: TriangleAlert, ok: CircleCheck };

function Checklist({ content }: { content: HazardsContent }) {
  const t = useT();
  const items = content.checklist;
  const [answers, setAnswers] = useState<boolean[]>([]);
  const step = answers.length;
  const done = step >= items.length;

  if (!done) {
    const q = items[step]!;
    const answer = (yes: boolean) => setAnswers((a) => [...a, yes]);
    return (
      <>
        <h2>{t("hazards.tool.checklist")}</h2>
        <p className="muted">{t("hazards.checklist.intro")}</p>
        <p className="small">{t("hazards.checklist.progress", { n: step + 1, total: items.length })}</p>
        <progress className="steps" value={step} max={items.length} aria-hidden="true" />
        <div className="box question">
          <strong>{q.question}</strong>
        </div>
        <div className="row">
          <button type="button" className="btn" onClick={() => answer(true)}>
            {t("hazards.checklist.yes")}
          </button>
          <button type="button" className="btn secondary" onClick={() => answer(false)}>
            {t("hazards.checklist.no")}
          </button>
        </div>
      </>
    );
  }

  const yes = items.filter((_, i) => answers[i]);
  const outcome = checklistOutcome(yes.map((q) => q.risk));
  const Icon = outcomeIcon[outcome];
  return (
    <>
      <h2>{t("hazards.tool.checklist")}</h2>
      <div className={`box outcome outcome-${outcome}`}>
        <Icon size={28} aria-hidden="true" />
        <div>
          <strong>{t(`hazards.checklist.outcome.${outcome}`)}</strong>
          <p>{t(`hazards.checklist.outcome.${outcome}.text`)}</p>
        </div>
      </div>
      {yes.length > 0 && (
        <>
          <h3>{t("hazards.checklist.adviceTitle")}</h3>
          <ul className="advice">
            {yes.map((q) => (
              <li key={q.id} className={q.risk === "very_high" ? "advice-attention" : "advice-info"}>
                <Info size={20} aria-hidden="true" />
                <span>
                  <strong>{q.question}</strong>
                  <br />
                  {q.advice}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <button type="button" className="btn secondary" onClick={() => setAnswers([])}>
        <RotateCcw size={16} aria-hidden="true" /> {t("hazards.checklist.restart")}
      </button>
    </>
  );
}

// ---------- Ferramenta: perfis de risco ----------

const severityIcon = { critical: ShieldAlert, high: TriangleAlert, medium: Info } as const;

function Profiles({ content, onOpen }: { content: HazardsContent; onOpen: (slug: string) => void }) {
  const t = useT();
  // Dado de saúde: só em memória, nunca guardado nem enviado.
  const [profile, setProfile] = useState<RiskProfile | null>(null);
  const chosen = profile ? content.profiles[profile] : null;

  return (
    <>
      <h2>{t("hazards.tool.profiles")}</h2>
      <p className="muted">{t("hazards.tool.profiles.sub")}</p>
      <p className="info">{t("hazards.profiles.privacy")}</p>
      <h3>{t("hazards.profiles.pick")}</h3>
      <div className="chips" role="radiogroup" aria-label={t("hazards.profiles.pick")}>
        {riskProfiles.map((p) => (
          <label key={p} className={profile === p ? "chip on" : "chip"}>
            <input type="radio" name="risk-profile" checked={profile === p} onChange={() => setProfile(p)} />
            {content.profiles[p].name}
          </label>
        ))}
      </div>
      {chosen && (
        <>
          <ul className="advice">
            {chosen.alerts.map((a, i) => {
              const Icon = severityIcon[a.severity];
              return (
                <li key={i} className={a.severity === "medium" ? "advice-info" : "advice-attention"}>
                  <Icon size={20} aria-hidden="true" />
                  <span>
                    <span className="badge">{t(`hazards.severity.${a.severity}`)}</span> <strong>{a.title}</strong>
                    <br />
                    {a.text}
                    <br />
                    <button type="button" className="link" onClick={() => onOpen(a.hazard)}>
                      {t("hazards.openSheet")} <ChevronRight size={14} aria-hidden="true" />
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
          <button type="button" className="link" onClick={() => setProfile(null)}>
            {t("hazards.profiles.clear")}
          </button>
        </>
      )}
    </>
  );
}

// ---------- Ferramenta: mitos e verdades ----------

function Myths({ content, onOpen }: { content: HazardsContent; onOpen: (slug: string) => void }) {
  const t = useT();
  return (
    <>
      <h2>{t("hazards.tool.myths")}</h2>
      <p className="muted">{t("hazards.tool.myths.sub")}</p>
      <ul className="myths">
        {content.hazards.flatMap((h) =>
          h.myths.map((m) => (
            <li key={`${h.slug}:${m.text}`} className={`verdict-${m.verdict}`}>
              <span className="badge">{t(`hazards.verdict.${m.verdict}`)}</span>
              <strong>{m.text}</strong>
              <span>{m.explanation}</span>
              <button type="button" className="link" onClick={() => onOpen(h.slug)}>
                {t("hazards.myths.fromSheet", { name: h.name })} <ChevronRight size={14} aria-hidden="true" />
              </button>
            </li>
          )),
        )}
      </ul>
    </>
  );
}

// ---------- Ferramenta: alertas oficiais e emergência ----------

function Official({ country }: { country: Country | null }) {
  const t = useT();
  const locale = useLocale();
  const info = officialAlerts[country ?? localeCountry[locale]];

  return (
    <>
      <h2>{t("hazards.tool.official")}</h2>
      <p className="muted">{t("hazards.official.intro")}</p>
      <a className="btn secondary" href={info.url} target="_blank" rel="noopener noreferrer">
        <ExternalLink size={16} aria-hidden="true" /> {t("hazards.official.open", { authority: info.authority })}
      </a>
      <div className="box emergency">
        <strong>{t("hazards.emergency.title")}</strong>
        <p>
          {info.poison
            ? t("hazards.emergency.text", { label: info.poison.label, phone: info.poison.phone, emergency: info.emergency })
            : info.emergency}
        </p>
      </div>
    </>
  );
}
