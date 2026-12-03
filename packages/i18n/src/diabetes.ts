/**
 * Conteúdo do Módulo 8 (saber de diabetes), por idioma. Mesma ideia das dicas e dos perigos:
 * cada edição tem as mesmas lições, escritas para o idioma e o país (mg/dL ou mmol/L, 112 ou 999),
 * e só se descarrega a do idioma da pessoa.
 * Os campos neutros (ids, gavetas, fontes, veredictos e quantos itens tem cada lista) são iguais em todos; um teste confirma.
 */
import type { Locale } from "./index";

export type DiabetesLesson = {
  id: string;
  section: string;
  title: string;
  summary: string;
  /** Parágrafos do texto. */
  body: string[];
  /** "Para levar": 2 a 4 frases curtas. */
  keyPoints: string[];
  /** Ids de `diabetesSources` (@nutaveo/domain). */
  sources: string[];
};

/** Uma página de sinais de alerta (açúcar baixo ou açúcar alto). */
export type DiabetesAlert = {
  title: string;
  intro: string;
  signs: string[];
  actions: string[];
  /** Quando ligar para a emergência ou ir à urgência. `{emergency}` é trocado pelo número do país. */
  urgent: string[];
  sources: string[];
};

export type DiabetesMyth = { text: string; verdict: "false" | "true" | "depends"; explanation: string };

export type DiabetesContent = {
  sections: Record<string, string>;
  lessons: DiabetesLesson[];
  alerts: { hypo: DiabetesAlert; hyper: DiabetesAlert };
  /** Legendas do desenho do método do prato. */
  plate: { veg: string; protein: string; carbs: string; water: string };
  myths: DiabetesMyth[];
  glossary: { term: string; text: string }[];
};

const loaders: Record<Locale, () => Promise<{ default: unknown }>> = {
  "pt-PT": () => import("./content/diabetes/pt-PT.json"),
  "pt-BR": () => import("./content/diabetes/pt-BR.json"),
  "es-ES": () => import("./content/diabetes/es-ES.json"),
  "en-GB": () => import("./content/diabetes/en-GB.json"),
  "en-US": () => import("./content/diabetes/en-US.json"),
};

const cache = new Map<Locale, DiabetesContent>();

/** Abre a edição do idioma (só descarrega o ficheiro desse idioma, uma vez). */
export async function loadDiabetes(locale: Locale): Promise<DiabetesContent> {
  const hit = cache.get(locale);
  if (hit) return hit;
  const mod = await loaders[locale]();
  const content = mod.default as DiabetesContent;
  cache.set(locale, content);
  return content;
}
