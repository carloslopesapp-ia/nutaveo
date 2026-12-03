/**
 * Módulo 8: saber de diabetes.
 *
 * Analogia: o folheto da consulta de enfermagem, mas no bolso. À frente, uma página vermelha (sinais de alerta);
 * depois três gavetas de lições curtas (perceber, comer, dia a dia); no fim, mitos, glossário e atalhos para
 * as receitas, a leitura de prato e o dicionário.
 * Sem IA e sem API para o conteúdo (vem de @nutaveo/i18n). O perfil de saúde só é lido para sugerir
 * a primeira lição, fica em memória no ecrã e nunca sai do aparelho.
 * Só educação: sem doses, sem diagnósticos, sempre com fonte e o aviso de que não substitui o médico.
 */
import { useEffect, useState } from "react";
import { ArrowLeft, BookA, BookOpen, ChevronRight, ExternalLink, Phone, Quote, Salad, Siren, UtensilsCrossed, type LucideIcon } from "lucide-react";
import {
  diabetesHealthLine,
  diabetesNationalSource,
  diabetesSections,
  diabetesSources,
  isDiabetesSourceId,
  lessonForConditions,
  officialAlerts,
  type Country,
  type DiabetesSourceId,
  type HealthData,
} from "@nutaveo/domain";
import type { DiabetesAlert, DiabetesContent, DiabetesLesson } from "@nutaveo/i18n/diabetes";
import { api } from "../api";
import { diabetesIcon } from "../diabetes/icons";
import { PlateMethod } from "../diabetes/PlateMethod";
import { useDiabetes } from "../diabetes/useDiabetes";
import { useLocale, useT } from "../i18n";

const localeCountry = { "pt-PT": "PT", "pt-BR": "BR", "es-ES": "ES", "en-GB": "GB", "en-US": "US" } as const satisfies Record<string, Country>;

type Route = { name: "home" } | { name: "lesson"; id: string } | { name: "alerts" } | { name: "myths" } | { name: "glossary" };

type Props = {
  country: Country | null;
  /** A pessoa autorizou os dados de saúde? Só então se lê o perfil (para sugerir a lição do seu tipo). */
  healthAllowed: boolean;
  initialLesson: string | null;
  onClose: (() => void) | null;
  onOpenRecipes: () => void;
  onOpenPlate: () => void;
  onOpenDictionary: () => void;
};

export function Diabetes({ country, healthAllowed, initialLesson, onClose, onOpenRecipes, onOpenPlate, onOpenDictionary }: Props) {
  const t = useT();
  const locale = useLocale();
  const { content, failed } = useDiabetes();
  const [route, setRoute] = useState<Route>(initialLesson ? { name: "lesson", id: initialLesson } : { name: "home" });
  const [suggested, setSuggested] = useState<{ lesson: string; condition: string } | null>(null);
  const where: Country = country ?? localeCountry[locale];

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [route]);

  // Perfil de saúde: só com consentimento, só para escolher a lição a sugerir. Fica em memória.
  useEffect(() => {
    if (!healthAllowed) return;
    let alive = true;
    api<HealthData>("GET", "/me/health").then(
      (h) => {
        const lesson = lessonForConditions(h.conditions);
        const condition = h.conditions.find((c) => c.startsWith("diabetes_") || c === "prediabetes");
        if (alive && lesson && condition) setSuggested({ lesson, condition });
      },
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [healthAllowed]);

  if (failed) return <p className="error">{t("diab.loadError")}</p>;
  if (!content) return <p className="muted">{t("common.loading")}</p>;

  const atHome = route.name === "home";
  const back = () => (atHome ? onClose?.() : setRoute({ name: "home" }));
  const canBack = !atHome || onClose !== null;
  const lesson = route.name === "lesson" ? content.lessons.find((l) => l.id === route.id) : undefined;

  return (
    <div className="panel diabetes">
      {canBack && (
        <button type="button" className="link back" onClick={back}>
          <ArrowLeft size={16} aria-hidden="true" /> {atHome ? t("common.back") : t("diab.back")}
        </button>
      )}
      {route.name === "home" && (
        <Home
          content={content}
          where={where}
          suggested={suggested}
          onRoute={setRoute}
          onOpenRecipes={onOpenRecipes}
          onOpenPlate={onOpenPlate}
          onOpenDictionary={onOpenDictionary}
        />
      )}
      {route.name === "lesson" && lesson && <Lesson lesson={lesson} content={content} where={where} onRoute={setRoute} onOpenRecipes={onOpenRecipes} />}
      {route.name === "lesson" && !lesson && <p className="muted">{t("diab.notFound")}</p>}
      {route.name === "alerts" && <Alerts content={content} where={where} />}
      {route.name === "myths" && <Myths content={content} />}
      {route.name === "glossary" && <Glossary content={content} />}
      <p className="small">{t("diab.basis")}</p>
      <p className="small">{t("diab.disclaimer")}</p>
    </div>
  );
}

// ---------- Início do módulo ----------

type HomeProps = {
  content: DiabetesContent;
  where: Country;
  suggested: { lesson: string; condition: string } | null;
  onRoute: (r: Route) => void;
  onOpenRecipes: () => void;
  onOpenPlate: () => void;
  onOpenDictionary: () => void;
};

function Home({ content, where, suggested, onRoute, onOpenRecipes, onOpenPlate, onOpenDictionary }: HomeProps) {
  const t = useT();
  const emergency = officialAlerts[where].emergency;
  const forYou = suggested ? content.lessons.find((l) => l.id === suggested.lesson) : undefined;

  const links: { icon: LucideIcon; title: Parameters<typeof t>[0]; sub: Parameters<typeof t>[0]; onClick: () => void }[] = [
    { icon: Salad, title: "diab.links.recipes", sub: "diab.links.recipes.sub", onClick: onOpenRecipes },
    { icon: UtensilsCrossed, title: "diab.links.plate", sub: "diab.links.plate.sub", onClick: onOpenPlate },
    { icon: BookOpen, title: "diab.links.dictionary", sub: "diab.links.dictionary.sub", onClick: onOpenDictionary },
  ];

  return (
    <>
      <h2>{t("diab.title")}</h2>
      <p className="muted">{t("diab.intro")}</p>

      <button type="button" className="alert-card" onClick={() => onRoute({ name: "alerts" })}>
        <span className="related-icon" aria-hidden="true">
          <Siren size={22} strokeWidth={2} />
        </span>
        <span className="grow">
          <strong>{t("diab.alerts.title")}</strong>
          <span className="small">{t("diab.alerts.sub", { emergency })}</span>
        </span>
        <ChevronRight size={18} aria-hidden="true" />
      </button>

      {forYou && suggested && (
        <button type="button" className="tip-today" onClick={() => onRoute({ name: "lesson", id: forYou.id })}>
          <span className="related-icon" aria-hidden="true">
            <BookOpen size={22} strokeWidth={2} />
          </span>
          <span className="grow">
            <span className="small">{t("diab.forYou", { condition: t(`condition.${suggested.condition}` as Parameters<typeof t>[0]) })}</span>
            <strong>{forYou.title}</strong>
            <span className="small">{forYou.summary}</span>
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      )}

      {diabetesSections.map((s) => {
        const Icon = diabetesIcon(s.icon);
        const lessons = content.lessons.filter((l) => l.section === s.id);
        return (
          <section key={s.id} className="related">
            <h3>{content.sections[s.id]}</h3>
            <ul className="haz-list">
              {lessons.map((l) => (
                <li key={l.id}>
                  <button type="button" onClick={() => onRoute({ name: "lesson", id: l.id })}>
                    <span className="related-icon" aria-hidden="true">
                      <Icon size={22} strokeWidth={2} />
                    </span>
                    <span className="grow">
                      <strong>{l.title}</strong>
                      <span className="small">{l.summary}</span>
                    </span>
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      <section className="related">
        <h3>{t("diab.more")}</h3>
        <ul className="tool-list">
          <li>
            <button type="button" onClick={() => onRoute({ name: "myths" })}>
              <span className="related-icon" aria-hidden="true">
                <Quote size={22} strokeWidth={2} />
              </span>
              <span className="grow">
                <strong>{t("diab.myths.title")}</strong>
                <span className="small">{t("diab.myths.sub")}</span>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </li>
          <li>
            <button type="button" onClick={() => onRoute({ name: "glossary" })}>
              <span className="related-icon" aria-hidden="true">
                <BookA size={22} strokeWidth={2} />
              </span>
              <span className="grow">
                <strong>{t("diab.glossary.title")}</strong>
                <span className="small">{t("diab.glossary.sub")}</span>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </li>
        </ul>
      </section>

      <section className="related">
        <h3>{t("diab.links.title")}</h3>
        <ul className="tool-list">
          {links.map((l) => (
            <li key={l.title}>
              <button type="button" onClick={l.onClick}>
                <span className="related-icon" aria-hidden="true">
                  <l.icon size={22} strokeWidth={2} />
                </span>
                <span className="grow">
                  <strong>{t(l.title)}</strong>
                  <span className="small">{t(l.sub)}</span>
                </span>
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

// ---------- Lição ----------

function Sources({ ids, where }: { ids: readonly string[]; where: Country }) {
  const t = useT();
  const national = diabetesNationalSource[where];
  const all = [...new Set<DiabetesSourceId>([...ids.filter(isDiabetesSourceId), national])];
  return (
    <div className="diab-sources">
      <strong className="hz-label">{t("diab.sources")}</strong>
      <ul>
        {all.map((id) => (
          <li key={id}>
            <a href={diabetesSources[id].url} target="_blank" rel="noopener noreferrer">
              {diabetesSources[id].org} <ExternalLink size={12} aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Lesson({ lesson, content, where, onRoute, onOpenRecipes }: { lesson: DiabetesLesson; content: DiabetesContent; where: Country; onRoute: (r: Route) => void; onOpenRecipes: () => void }) {
  const t = useT();
  const section = diabetesSections.find((s) => s.id === lesson.section);
  const Icon = diabetesIcon(section?.icon ?? "");
  const i = content.lessons.findIndex((l) => l.id === lesson.id);
  const next = content.lessons[i + 1];

  return (
    <>
      <div className="haz-head">
        <span className="related-icon big" aria-hidden="true">
          <Icon size={28} strokeWidth={2} />
        </span>
        <div>
          <span className="tag">{content.sections[lesson.section]}</span>
          <h2>{lesson.title}</h2>
        </div>
      </div>
      <p className="tip-body lead">{lesson.summary}</p>
      {lesson.id === "plate" && <PlateMethod labels={content.plate} />}
      {lesson.body.map((p, k) => (
        <p key={k} className="tip-body">
          {p}
        </p>
      ))}
      <div className="box key-points">
        <strong>{t("diab.keyPoints")}</strong>
        <ul className="dots">
          {lesson.keyPoints.map((k) => (
            <li key={k}>{k}</li>
          ))}
        </ul>
      </div>
      {lesson.section === "food" && (
        <button type="button" className="btn secondary" onClick={onOpenRecipes}>
          <Salad size={18} aria-hidden="true" /> {t("diab.links.recipes")}
        </button>
      )}
      <Sources ids={lesson.sources} where={where} />
      {next && (
        <button type="button" className="tip-today" onClick={() => onRoute({ name: "lesson", id: next.id })}>
          <span className="grow">
            <span className="small">{t("diab.next")}</span>
            <strong>{next.title}</strong>
          </span>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      )}
    </>
  );
}

// ---------- Sinais de alerta ----------

function AlertBlock({ alert, emergency }: { alert: DiabetesAlert; emergency: string }) {
  const t = useT();
  return (
    <section className="related">
      <h3>{alert.title}</h3>
      <p className="tip-body">{alert.intro}</p>
      <div className="box">
        <strong className="hz-label">{t("diab.signs")}</strong>
        <ul className="dots">
          {alert.signs.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </div>
      <div className="box">
        <strong className="hz-label">{t("diab.actions")}</strong>
        <ol className="steps">
          {alert.actions.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      </div>
      <div className="box urgent">
        <strong className="hz-label">{t("diab.urgent")}</strong>
        <ul className="dots">
          {alert.urgent.map((s) => (
            <li key={s}>{s.replaceAll("{emergency}", emergency)}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Alerts({ content, where }: { content: DiabetesContent; where: Country }) {
  const t = useT();
  const emergency = officialAlerts[where].emergency;
  const line = diabetesHealthLine[where];
  const sources = [...content.alerts.hypo.sources, ...content.alerts.hyper.sources];
  return (
    <>
      <h2>{t("diab.alerts.title")}</h2>
      <p className="muted">{t("diab.alerts.intro")}</p>
      <a className="btn danger call" href={`tel:${emergency}`}>
        <Phone size={18} aria-hidden="true" /> {t("diab.call", { emergency })}
      </a>
      {line && <p className="small">{t("diab.healthLine", { label: line.label, phone: line.phone })}</p>}
      <AlertBlock alert={content.alerts.hypo} emergency={emergency} />
      <AlertBlock alert={content.alerts.hyper} emergency={emergency} />
      <Sources ids={sources} where={where} />
    </>
  );
}

// ---------- Mitos e glossário ----------

function Myths({ content }: { content: DiabetesContent }) {
  const t = useT();
  const [shown, setShown] = useState<number[]>([]);
  return (
    <>
      <h2>{t("diab.myths.title")}</h2>
      <p className="muted">{t("diab.myths.sub")}</p>
      <ul className="myths">
        {content.myths.map((m, i) => {
          const open = shown.includes(i);
          return (
            <li key={i} className={open ? `verdict-${m.verdict}` : undefined}>
              <strong>{m.text}</strong>
              {open ? (
                <>
                  <span className="badge">{t(`hazards.verdict.${m.verdict}`)}</span>
                  <span>{m.explanation}</span>
                </>
              ) : (
                <button type="button" className="link" onClick={() => setShown([...shown, i])}>
                  {t("diab.myths.reveal")}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Glossary({ content }: { content: DiabetesContent }) {
  const t = useT();
  return (
    <>
      <h2>{t("diab.glossary.title")}</h2>
      <p className="muted">{t("diab.glossary.sub")}</p>
      <dl className="glossary">
        {content.glossary.map((g) => (
          <div key={g.term}>
            <dt>{g.term}</dt>
            <dd>{g.text}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
