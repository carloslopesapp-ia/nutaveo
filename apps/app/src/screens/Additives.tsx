/**
 * Módulo 11: aditivos.
 *
 * Analogia: um dicionário de 133 entradas com pesquisa. Cada entrada diz para que serve o aditivo,
 * quem deve ter cuidado, se é vegano e o estatuto na UE e nos EUA. Só informa: nunca diz "pode" ou
 * "não pode" a ninguém, nem mostra quantidades.
 * Textos de interface: @nutaveo/i18n. Texto livre de cada aditivo: conteúdo em pt-PT por agora
 * (a app avisa nos outros idiomas), ver docs/MODULO-11.md.
 */
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ChevronRight, Leaf, ShieldAlert, TriangleAlert } from "lucide-react";
import { buildECodeIndex, codesCovered, hazardsByAdditive } from "@nutaveo/domain";
import { hasOwnTexts, loadAdditives, type AdditiveItem, type AdditivesContent } from "@nutaveo/i18n/additives";
import type { MessageKey } from "@nutaveo/i18n";
import { useLocale, useT } from "../i18n";
import { useHazards } from "../hazards/useHazards";
import { useOpenHazard } from "../nav";

type Props = {
  /** Aditivo a abrir logo (vem de um produto ou de uma ficha de perigo). */
  initialCode: string | null;
  /** Só quando se chegou aqui vindo de outro ecrã: volta lá. */
  onClose: (() => void) | null;
};

/** Sem acentos nem maiúsculas, para a pesquisa achar "acido" em "Ácido". */
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

type Flag = "caution" | "vegan" | "vegetarian" | "banned";
const flags: Flag[] = ["caution", "vegan", "vegetarian", "banned"];
const flagKey: Record<Flag, MessageKey> = {
  caution: "additives.filter.caution",
  vegan: "additives.filter.vegan",
  vegetarian: "additives.filter.vegetarian",
  banned: "additives.filter.banned",
};

function useAdditives(): { content: AdditivesContent | null; failed: boolean } {
  const locale = useLocale();
  const [content, setContent] = useState<AdditivesContent | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    setFailed(false);
    loadAdditives(locale).then(
      (c) => alive && setContent(c),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [locale]);
  return { content, failed };
}

export function Additives({ initialCode, onClose }: Props) {
  const t = useT();
  const locale = useLocale();
  const { content, failed } = useAdditives();
  const [selected, setSelected] = useState<string | null>(null);
  const find = useMemo(() => (content ? buildECodeIndex(content.items) : null), [content]);

  // Abre logo o aditivo pedido (uma vez, quando o conteúdo chega).
  const [consumed, setConsumed] = useState(false);
  useEffect(() => {
    if (consumed || !find || !initialCode) return;
    setConsumed(true);
    const hit = find(initialCode);
    if (hit) setSelected(hit.code);
  }, [consumed, find, initialCode]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [selected]);

  if (failed) return <p className="error">{t("additives.loadError")}</p>;
  if (!content) return <p className="muted">{t("common.loading")}</p>;

  const item = selected ? content.items.find((i) => i.code === selected) : undefined;
  const back = () => (selected ? setSelected(null) : onClose?.());
  const canBack = selected !== null || onClose !== null;

  return (
    <div className="panel additives-screen">
      {canBack && (
        <button type="button" className="link back" onClick={back}>
          <ArrowLeft size={16} aria-hidden="true" /> {selected ? t("additives.back") : t("common.back")}
        </button>
      )}
      {item ? <Detail item={item} /> : <List content={content} onOpen={setSelected} />}
      {!hasOwnTexts(locale) && <p className="info">{t("additives.ptOnly")}</p>}
      <p className="small">{t("additives.disclaimer")}</p>
    </div>
  );
}

// ---------- Lista ----------

function List({ content, onOpen }: { content: AdditivesContent; onOpen: (code: string) => void }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [fn, setFn] = useState("");
  const [on, setOn] = useState<Set<Flag>>(new Set());

  const functions = useMemo(() => [...new Set(content.items.flatMap((i) => i.functions))].sort((a, b) => t(`additive.function.${a}` as MessageKey).localeCompare(t(`additive.function.${b}` as MessageKey))), [content, t]);

  const shown = useMemo(() => {
    const q = plain(query.trim());
    return content.items.filter((i) => {
      if (fn && !i.functions.includes(fn)) return false;
      if (on.has("caution") && !i.caution) return false;
      if (on.has("vegan") && i.vegan !== "yes") return false;
      if (on.has("vegetarian") && i.vegetarian !== "yes") return false;
      if (on.has("banned") && !i.bannedEU) return false;
      if (!q) return true;
      return plain(i.code).includes(q) || plain(i.name).includes(q) || plain(i.functionText).includes(q);
    });
  }, [content, query, fn, on]);

  const toggle = (f: Flag) =>
    setOn((cur) => {
      const next = new Set(cur);
      if (next.has(f)) next.delete(f);
      else next.add(f);
      return next;
    });

  return (
    <>
      <h2>{t("additives.title")}</h2>
      <p className="muted">{t("additives.intro", { n: content.items.length })}</p>
      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("additives.search")} aria-label={t("additives.search.label")} />
      <label className="filter">
        <span className="small">{t("additives.filter.function")}</span>
        <select value={fn} onChange={(e) => setFn(e.target.value)}>
          <option value="">{t("additives.filter.allFunctions")}</option>
          {functions.map((f) => (
            <option key={f} value={f}>
              {t(`additive.function.${f}` as MessageKey)}
            </option>
          ))}
        </select>
      </label>
      <div className="chips">
        {flags.map((f) => (
          <label key={f} className={on.has(f) ? "chip on" : "chip"}>
            <input type="checkbox" checked={on.has(f)} onChange={() => toggle(f)} />
            {t(flagKey[f])}
          </label>
        ))}
      </div>
      <p className="small">{t("additives.count", { n: shown.length })}</p>
      {shown.length === 0 ? (
        <p className="muted">{t("additives.empty")}</p>
      ) : (
        <ul className="haz-list">
          {shown.map((i) => (
            <li key={i.code}>
              <button type="button" onClick={() => onOpen(i.code)}>
                <span className="e-code">{i.code}</span>
                <span className="grow">
                  <strong>{i.name}</strong>
                  <span className="small">{i.functions.map((f) => t(`additive.function.${f}` as MessageKey)).join(" · ")}</span>
                </span>
                {i.caution && <span className="badge st-partial">{t("additives.cautionTag")}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// ---------- Ficha de um aditivo ----------

const triTone = { yes: "st-safe", maybe: "st-partial", no: "st-unsafe" } as const;
const statusTone = { approved: "st-safe", restricted: "st-partial", warning: "st-partial", banned: "st-unsafe", unknown: "" } as const;

function Detail({ item: i }: { item: AdditiveItem }) {
  const t = useT();
  const openHazard = useOpenHazard();
  const { content: hazards } = useHazards();
  const slug = codesCovered(i.code).map((c) => hazardsByAdditive[c]).find((s) => s !== undefined);
  const hazard = slug ? hazards?.hazards.find((h) => h.slug === slug) : undefined;

  return (
    <>
      <div className="haz-head">
        <span className="e-code big">{i.code}</span>
        <h2>{i.name}</h2>
      </div>
      <p className="muted">{i.functions.map((f) => t(`additive.function.${f}` as MessageKey)).join(" · ")}</p>

      <div className="codes">
        <span className={`badge ${statusTone[i.eu]}`}>{t(`additives.eu.${i.eu}`)}</span>
        <span className={`badge ${statusTone[i.us]}`}>{t(`additives.us.${i.us}`)}</span>
      </div>

      <h3>{t("additives.section.function")}</h3>
      <p>{i.functionText}</p>

      <h3>{t("additives.section.who")}</h3>
      {i.caution ? (
        <>
          {i.groups.length > 0 && (
            <div className="chips">
              {i.groups.map((g) => (
                <span key={g} className="chip">
                  {t(`additives.group.${g}` as MessageKey)}
                </span>
              ))}
            </div>
          )}
          <ul className="advice">
            <li className="advice-info">
              <ShieldAlert size={20} aria-hidden="true" />
              <span>{i.whoShouldAvoid}</span>
            </li>
          </ul>
        </>
      ) : (
        <p className="muted">{t("additives.noRestrictions")}</p>
      )}

      {i.adverse && (
        <>
          <h3>{t("additives.section.effects")}</h3>
          <ul className="advice">
            <li className="advice-attention">
              <TriangleAlert size={20} aria-hidden="true" />
              <span>{i.adverse}</span>
            </li>
          </ul>
        </>
      )}

      <h3>{t("additives.section.diet")}</h3>
      <ul className="rows">
        <li>
          <Leaf size={18} aria-hidden="true" />
          <span className="grow">{t(`additives.vegan.${i.vegan}`)}</span>
          <span className={`badge ${triTone[i.vegan]}`}>{t(`additives.filter.vegan`)}</span>
        </li>
        <li>
          <Leaf size={18} aria-hidden="true" />
          <span className="grow">{t(`additives.vegetarian.${i.vegetarian}`)}</span>
          <span className={`badge ${triTone[i.vegetarian]}`}>{t(`additives.filter.vegetarian`)}</span>
        </li>
      </ul>
      {i.veganNote && <p className="small">{i.veganNote}</p>}

      <h3>{t("additives.section.origin")}</h3>
      <p>{i.origin}</p>

      {(i.allergens.length > 0 || i.allergenText) && (
        <>
          <h3>{t("additives.section.allergens")}</h3>
          {i.allergens.length > 0 && (
            <div className="chips">
              {i.allergens.map((a) => (
                <span key={a} className="chip">
                  {t(`allergen.${a}` as MessageKey)}
                </span>
              ))}
            </div>
          )}
          {i.allergenText && <p className="small">{i.allergenText}</p>}
        </>
      )}

      <h3>{t("additives.section.where")}</h3>
      {i.foodTypes.length > 0 && (
        <div className="chips">
          {i.foodTypes.map((f) => (
            <span key={f} className="chip">
              {t(`additives.food.${f}`)}
            </span>
          ))}
        </div>
      )}
      <p>{i.foods}</p>

      {hazard && (
        <button type="button" className="btn secondary" onClick={() => openHazard(hazard.slug)}>
          {t("additives.moreOnHazard", { name: hazard.name })} <ChevronRight size={16} aria-hidden="true" />
        </button>
      )}
    </>
  );
}
