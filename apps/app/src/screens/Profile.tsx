/** Perfil em 3 passos: sobre ti → o teu corpo → a tua saúde. */
import { useEffect, useState } from "react";
import type { MessageKey } from "@nutaveo/i18n";
import {
  activityLevels,
  allergens,
  cmToFtIn,
  countries,
  ftInToCm,
  kgToLb,
  lbToKg,
  markets,
  diets,
  healthConditions,
  sexes,
  type ConsentState,
  type Country,
  type HealthData,
  type Profile as ProfileData,
} from "@nutaveo/domain";
import { api, errorMessage } from "../api";
import { useT } from "../i18n";

const empty: ProfileData = {
  displayName: null,
  birthYear: null,
  sex: null,
  country: null,
  heightCm: null,
  weightKg: null,
  activityLevel: null,
  diet: null,
};

const num = (v: string) => (v === "" ? null : Number(v));

type Props = { consents: ConsentState; suggestedCountry: Country | null; onDone: () => void };

export function Profile({ consents, suggestedCountry, onDone }: Props) {
  const t = useT();
  const [step, setStep] = useState(1);
  const [p, setP] = useState<ProfileData>(empty);
  const [health, setHealth] = useState<HealthData>({ conditions: [], allergies: [] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const healthAllowed = consents.health_data.current;

  useEffect(() => {
    // Guarda o país sugerido se o perfil ainda não tiver um.
    api<ProfileData>("GET", "/me/profile").then((data) => setP((old) => ({ ...data, country: data.country ?? old.country })), () => undefined);
    if (healthAllowed) api<HealthData>("GET", "/me/health").then(setHealth, () => undefined);
  }, [healthAllowed]);

  // Sem país no perfil, sugere o país onde a pessoa está (Módulo 2). Nunca troca um país já escolhido.
  useEffect(() => {
    if (suggestedCountry) setP((old) => (old.country ? old : { ...old, country: suggestedCountry }));
  }, [suggestedCountry]);

  // Medidas do país: EUA em pés/polegadas/libras; o perfil guarda sempre cm e kg.
  const imperial = p.country ? markets[p.country].units === "imperial" : false;
  const ftIn = p.heightCm ? cmToFtIn(p.heightCm) : null;

  const set = <K extends keyof ProfileData>(k: K, v: ProfileData[K]) => setP((old) => ({ ...old, [k]: v }));

  async function saveProfile(next: number) {
    setBusy(true);
    setError(null);
    try {
      if (p.birthYear && new Date().getFullYear() - p.birthYear < 16) {
        setError("error.minAge");
        return;
      }
      await api("PUT", "/me/profile", p);
      setStep(next);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    setBusy(true);
    setError(null);
    try {
      if (healthAllowed) await api("PUT", "/me/health", health);
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const toggle = <K extends keyof HealthData>(k: K, v: HealthData[K][number]) =>
    setHealth((h) => {
      const list = h[k] as string[];
      return { ...h, [k]: list.includes(v) ? list.filter((x) => x !== v) : [...list, v] };
    });

  const stepTitle: MessageKey[] = ["profile.stepPersonal", "profile.stepBody", "profile.stepHealth"];

  return (
    <section className="panel">
      <h2>{t("profile.title")}</h2>
      <p className="muted">
        {t("profile.step", { n: step })} · {t(stepTitle[step - 1]!)}
      </p>
      {error && <p className="error" role="alert">{t(error)}</p>}

      {step === 1 && (
        <div className="form">
          <label>
            {t("profile.displayName")}
            <input value={p.displayName ?? ""} maxLength={60} onChange={(e) => set("displayName", e.target.value || null)} />
          </label>
          <label>
            {t("profile.birthYear")}
            <input
              type="number"
              inputMode="numeric"
              min={1900}
              max={new Date().getFullYear() - 16}
              value={p.birthYear ?? ""}
              onChange={(e) => set("birthYear", num(e.target.value))}
            />
          </label>
          <label>
            {t("profile.country")}
            <select value={p.country ?? ""} onChange={(e) => set("country", (e.target.value || null) as ProfileData["country"])}>
              <option value="" />
              {countries.map((c) => (
                <option key={c} value={c}>
                  {t(`country.${c}`)}
                </option>
              ))}
            </select>
          </label>
          <fieldset>
            <legend>{t("profile.sex")}</legend>
            {sexes.map((s) => (
              <label key={s} className="radio">
                <input type="radio" name="sex" checked={p.sex === s} onChange={() => set("sex", s)} /> {t(`sex.${s}`)}
              </label>
            ))}
          </fieldset>
          <button className="btn" disabled={busy || !p.birthYear || !p.country} onClick={() => saveProfile(2)}>
            {t("common.next")}
          </button>
        </div>
      )}

      {step === 2 && (
        <div className="form">
          {imperial ? (
            <>
              <div className="row">
                <label>
                  {t("profile.heightFt")}
                  <input
                    type="number"
                    inputMode="numeric"
                    min={2}
                    max={8}
                    value={ftIn?.ft ?? ""}
                    onChange={(e) => {
                      const ft = num(e.target.value);
                      set("heightCm", ft === null ? null : ftInToCm(ft, ftIn?.in ?? 0));
                    }}
                  />
                </label>
                <label>
                  {t("profile.heightIn")}
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={11}
                    value={ftIn?.in ?? ""}
                    onChange={(e) => set("heightCm", ftInToCm(ftIn?.ft ?? 0, num(e.target.value) ?? 0))}
                  />
                </label>
              </div>
              <label>
                {t("profile.weightLb")}
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  min={45}
                  max={880}
                  value={p.weightKg ? kgToLb(p.weightKg) : ""}
                  onChange={(e) => {
                    const lb = num(e.target.value);
                    set("weightKg", lb === null ? null : lbToKg(lb));
                  }}
                />
              </label>
            </>
          ) : (
            <>
              <label>
                {t("profile.height")}
                <input type="number" inputMode="numeric" min={50} max={250} value={p.heightCm ?? ""} onChange={(e) => set("heightCm", num(e.target.value))} />
              </label>
              <label>
                {t("profile.weight")}
                <input type="number" inputMode="decimal" step="0.1" min={20} max={400} value={p.weightKg ?? ""} onChange={(e) => set("weightKg", num(e.target.value))} />
              </label>
            </>
          )}
          <label>
            {t("profile.activity")}
            <select value={p.activityLevel ?? ""} onChange={(e) => set("activityLevel", (e.target.value || null) as ProfileData["activityLevel"])}>
              <option value="" />
              {activityLevels.map((a) => (
                <option key={a} value={a}>
                  {t(`activity.${a}`)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t("profile.diet")}
            <select value={p.diet ?? ""} onChange={(e) => set("diet", (e.target.value || null) as ProfileData["diet"])}>
              <option value="" />
              {diets.map((d) => (
                <option key={d} value={d}>
                  {t(`diet.${d}`)}
                </option>
              ))}
            </select>
          </label>
          <div className="row">
            <button className="btn secondary" onClick={() => setStep(1)}>
              {t("common.back")}
            </button>
            <button className="btn" disabled={busy} onClick={() => saveProfile(3)}>
              {t("common.next")}
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="form">
          {healthAllowed ? (
            <>
              <fieldset>
                <legend>{t("profile.conditions")}</legend>
                {healthConditions.map((c) => (
                  <label key={c} className="radio">
                    <input type="checkbox" checked={health.conditions.includes(c)} onChange={() => toggle("conditions", c)} />{" "}
                    {t(`condition.${c}`)}
                  </label>
                ))}
              </fieldset>
              <fieldset>
                <legend>{t("profile.allergies")}</legend>
                <div className="chips">
                  {allergens.map((a) => (
                    <label key={a} className={health.allergies.includes(a) ? "chip on" : "chip"}>
                      <input type="checkbox" checked={health.allergies.includes(a)} onChange={() => toggle("allergies", a)} />
                      {t(`allergen.${a}`)}
                    </label>
                  ))}
                </div>
              </fieldset>
              <p className="muted small">{t("profile.healthDisclaimer")}</p>
            </>
          ) : (
            <p className="info">{t("profile.healthLocked")}</p>
          )}
          <div className="row">
            <button className="btn secondary" onClick={() => setStep(2)}>
              {t("common.back")}
            </button>
            <button className="btn" disabled={busy} onClick={finish}>
              {t("common.finish")}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
