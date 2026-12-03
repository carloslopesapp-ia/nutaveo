/**
 * Módulo 8: saber de diabetes (regras que não dependem do idioma).
 *
 * Analogia: é o folheto que se recebe na consulta de enfermagem, mas arrumado em três gavetas
 * (perceber a diabetes, comer com diabetes, dia a dia), com uma página vermelha à frente: os sinais de alerta.
 * Os textos estão em @nutaveo/i18n (uma edição por idioma). Só educação: sem doses, sem diagnósticos.
 */
import type { Country } from "./markets";
import type { HealthCondition } from "./index";

/** Gavetas pela ordem do ecrã. `icon` é um nome Lucide (a app converte). */
export const diabetesSections = [
  { id: "basics", icon: "BookOpen" },
  { id: "food", icon: "Salad" },
  { id: "life", icon: "HeartPulse" },
] as const;
export type DiabetesSection = (typeof diabetesSections)[number]["id"];
export const diabetesSectionIds = diabetesSections.map((s) => s.id) as DiabetesSection[];

/** Todas as lições, pela ordem do ecrã (a mesma nos 5 idiomas; um teste confirma). */
export const diabetesLessonIds = [
  "what-is", "type-1", "type-2", "gestational", "prediabetes", "follow-up",
  "carbs", "fibre-gi", "plate", "labels", "drinks", "routine",
  "move", "feet-eyes", "sick-days",
] as const;
export type DiabetesLessonId = (typeof diabetesLessonIds)[number];
export const isDiabetesLessonId = (v: string): v is DiabetesLessonId => (diabetesLessonIds as readonly string[]).includes(v);

/**
 * Fontes oficiais que os textos seguem. A app mostra o nome e a ligação.
 * Carlos: confirmar as ligações antes de publicar (os sites mudam de endereço).
 */
export const diabetesSources = {
  who: { org: "OMS / WHO", url: "https://www.who.int/news-room/fact-sheets/detail/diabetes" },
  idf: { org: "IDF", url: "https://idf.org" },
  ada: { org: "American Diabetes Association", url: "https://diabetes.org/living-with-diabetes/hypoglycemia-low-blood-glucose/symptoms-treatment" },
  cdc: { org: "CDC", url: "https://www.cdc.gov/diabetes/healthy-eating/diabetes-meal-planning.html" },
  cdcHypo: { org: "CDC", url: "https://www.cdc.gov/diabetes/treatment/treatment-low-blood-sugar-hypoglycemia.html" },
  nhs: { org: "NHS", url: "https://www.nhs.uk/conditions/diabetes/" },
  nhsHypo: { org: "NHS", url: "https://www.nhs.uk/conditions/low-blood-sugar-hypoglycaemia/" },
  sns24: { org: "SNS 24", url: "https://www.sns24.gov.pt" },
  dgs: { org: "DGS", url: "https://www.dgs.pt" },
  sanidad: { org: "Ministerio de Sanidad", url: "https://www.sanidad.gob.es/ciudadanos/enfLesiones/enfNoTransmisibles/diabetes/diabetes.htm" },
  msBr: { org: "Ministério da Saúde", url: "https://www.gov.br/saude/pt-br/assuntos/diabetes" },
} as const;
export type DiabetesSourceId = keyof typeof diabetesSources;
export const isDiabetesSourceId = (v: string): v is DiabetesSourceId => v in diabetesSources;

/** A fonte oficial do país da pessoa, mostrada em todas as lições ao lado das fontes internacionais. */
export const diabetesNationalSource: Record<Country, DiabetesSourceId> = {
  PT: "sns24",
  ES: "sanidad",
  BR: "msBr",
  GB: "nhs",
  US: "cdc",
};

/**
 * Linha de saúde não urgente (para dúvidas: "devo ir ao médico?"). Só onde há uma nacional única.
 * Em Espanha o número muda de região para região; no Brasil e nos EUA não há uma linha clínica nacional.
 * A emergência (112, 192, 999, 911) vem de `officialAlerts`, a mesma tabela dos perigos alimentares.
 */
export const diabetesHealthLine: Record<Country, { label: string; phone: string } | null> = {
  PT: { label: "SNS 24", phone: "808 24 24 24" },
  ES: null,
  BR: null,
  GB: { label: "NHS 111", phone: "111" },
  US: null,
};

/** Tipos de diabetes do perfil de saúde e a lição que lhes corresponde. */
export const diabetesConditionLesson: Partial<Record<HealthCondition, DiabetesLessonId>> = {
  diabetes_type1: "type-1",
  diabetes_type2: "type-2",
  diabetes_gestational: "gestational",
  prediabetes: "prediabetes",
};

/** A primeira lição a sugerir a quem tem diabetes no perfil (ou null). Só corre no aparelho. */
export function lessonForConditions(conditions: readonly HealthCondition[]): DiabetesLessonId | null {
  for (const c of conditions) {
    const id = diabetesConditionLesson[c];
    if (id) return id;
  }
  return null;
}

/**
 * Aviso vermelho (pedido do Carlos): quando o perfil tem diabetes e a leitura (prato ou produto)
 * traz um conselho de diabetes com nível "attention", a app abre uma janela com a cor de perigo.
 * Os conselhos só trazem códigos de diabetes se a pessoa deu consentimento de saúde e tem diabetes no perfil,
 * por isso esta função só olha para os conselhos que a API já calculou.
 * Devolve os gramas a mostrar, ou null se não houver aviso.
 */
export function diabetesWarning(
  advice: readonly { code: string; level: string; params?: Record<string, string | number> }[],
): { carbsG: number | null; sugarsG: number | null } | null {
  const grams = (code: string) => {
    const a = advice.find((x) => x.code === code && x.level === "attention");
    if (!a) return null;
    const g = Number(a.params?.grams);
    return Number.isFinite(g) ? g : null;
  };
  const carbsG = grams("diabetes_carbs");
  const sugarsG = grams("diabetes_sugars");
  return carbsG === null && sugarsG === null ? null : { carbsG, sugarsG };
}
