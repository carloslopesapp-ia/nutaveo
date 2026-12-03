import { useEffect, useState } from "react";
import { loadDiabetes, type DiabetesContent } from "@nutaveo/i18n/diabetes";
import { useLocale } from "../i18n";

/** Abre o manual da diabetes no idioma da pessoa (descarrega só esse ficheiro, uma vez). */
export function useDiabetes(): { content: DiabetesContent | null; failed: boolean } {
  const locale = useLocale();
  const [state, setState] = useState<{ locale: string; content: DiabetesContent } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    loadDiabetes(locale).then(
      (content) => alive && setState({ locale, content }),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [locale]);

  return { content: state?.locale === locale ? state.content : null, failed };
}
