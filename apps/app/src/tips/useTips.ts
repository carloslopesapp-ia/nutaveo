import { useEffect, useState } from "react";
import { loadTips, type TipsContent } from "@nutaveo/i18n/tips";
import { useLocale } from "../i18n";

/** Abre as dicas no idioma da pessoa (descarrega só esse ficheiro, uma vez). */
export function useTips(): { content: TipsContent | null; failed: boolean } {
  const locale = useLocale();
  const [state, setState] = useState<{ locale: string; content: TipsContent } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    loadTips(locale).then(
      (content) => alive && setState({ locale, content }),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [locale]);

  return { content: state?.locale === locale ? state.content : null, failed };
}
