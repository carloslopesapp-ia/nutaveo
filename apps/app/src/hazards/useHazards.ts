import { useEffect, useState } from "react";
import { loadHazards, type HazardsContent } from "@nutaveo/i18n/hazards";
import { useLocale } from "../i18n";

/** Abre as fichas no idioma da pessoa (descarrega só esse ficheiro, uma vez). */
export function useHazards(): { content: HazardsContent | null; failed: boolean } {
  const locale = useLocale();
  const [state, setState] = useState<{ locale: string; content: HazardsContent } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    loadHazards(locale).then(
      (content) => alive && setState({ locale, content }),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [locale]);

  return { content: state?.locale === locale ? state.content : null, failed };
}
