import { useCallback, useState } from "react";

/**
 * Dicas guardadas: ficam só neste aparelho (localStorage). Não são dados de saúde nem de conta,
 * por isso não vão para a API. Se o armazenamento estiver bloqueado (modo privado), a app continua
 * a funcionar, apenas sem lembrar o que foi guardado.
 */
const KEY = "nutaveo.tips.saved";

function read(): string[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function useSavedTips(): { saved: string[]; toggle: (id: string) => void } {
  const [saved, setSaved] = useState<string[]>(read);
  const toggle = useCallback((id: string) => {
    setSaved((cur) => {
      const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // sem armazenamento: fica só nesta sessão.
      }
      return next;
    });
  }, []);
  return { saved, toggle };
}
