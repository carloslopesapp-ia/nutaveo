/** Foto do prato: carregar ficheiro, ou IA a partir dos ingredientes e passos (a IA desenha, não pesa). */
import { useRef, useState } from "react";
import { ImageOff, Loader2, Sparkles, Trash2, Upload } from "lucide-react";
import { RECIPE_LIMITS_ADMIN } from "@nutaveo/domain";
import { API_URL, api, upload } from "@/api";
import { Button } from "@/components/ui/button";
import { Card, Textarea } from "@/components/form";
import { useT } from "@/i18n";
import { useErrorText } from "./shared";
import type { EditorApi } from "./RecipeEditor";

export function Photo({ ctx }: { ctx: EditorApi }) {
  const t = useT();
  const errText = useErrorText();
  const { recipe, run } = ctx;
  const file = useRef<HTMLInputElement>(null);
  const [prompt, setPrompt] = useState(recipe.imagePrompt);
  const [busy, setBusy] = useState<"gen" | "up" | null>(null);
  const [v, setV] = useState(() => Date.now());
  const [err, setErr] = useState<string | null>(null);
  const base = `/admin/recipes/${recipe.id}`;
  const checkerboard = { backgroundImage: "repeating-conic-gradient(var(--muted) 0% 25%, transparent 0% 50%)", backgroundSize: "16px 16px" };

  async function generate() {
    setBusy("gen");
    setErr(null);
    try {
      await api("POST", `${base}/image/generate`, { prompt });
      setV(Date.now());
      await ctx.reload();
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(null);
    }
  }
  async function send(f: File) {
    setBusy("up");
    setErr(null);
    try {
      await upload(`${base}/image`, f);
      setV(Date.now());
      await ctx.reload();
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(null);
    }
  }
  const box = "flex aspect-square w-full max-w-xs items-center justify-center overflow-hidden rounded-3xl ring-1 ring-border";

  return (
    <Card title={t("admin.rb.photo")} hint={t("admin.rb.photoHint")}>
      <div className="grid gap-5 md:grid-cols-[auto_1fr]">
        <div className="flex flex-col gap-3">
          <div className={box} style={checkerboard}>
            {recipe.hasImage ? <img src={`${API_URL}${base}/image?v=${v}`} alt={recipe.title} className="size-full object-contain" /> : <ImageOff className="size-8 text-muted-foreground" />}
          </div>
          <input ref={file} type="file" hidden accept="image/png,image/webp,image/jpeg" onChange={(e) => e.target.files?.[0] && send(e.target.files[0])} />
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => file.current?.click()}>
              {busy === "up" ? <Loader2 className="animate-spin" /> : <Upload />} {recipe.hasImage ? t("admin.replace") : t("admin.upload")}
            </Button>
            {recipe.hasImage ? (
              <Button variant="ghost" size="sm" onClick={() => run(() => api("DELETE", `${base}/image`)).then(() => setV(Date.now()))}>
                <Trash2 /> {t("admin.remove")}
              </Button>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground">{t("admin.rb.photoFormats")}</p>
        </div>

        <div className="flex flex-col gap-3">
          <h3 className="font-heading text-sm font-bold">{t("admin.rb.aiTitle")}</h3>
          <Textarea value={prompt} maxLength={RECIPE_LIMITS_ADMIN.promptMax} placeholder={t("admin.rb.promptPh")} onChange={(e) => setPrompt(e.target.value)} />
          <p className="text-xs text-muted-foreground">{t("admin.rb.promptHint", { n: recipe.servings })}</p>
          <div>
            <Button onClick={generate} disabled={busy !== null || recipe.ingredients.length === 0}>
              {busy === "gen" ? <Loader2 className="animate-spin" /> : <Sparkles />} {busy === "gen" ? t("admin.rb.generating") : t("admin.rb.generate")}
            </Button>
          </div>
          {err ? (
            <p role="alert" className="text-sm text-destructive">
              {err}
            </p>
          ) : null}
          {recipe.hasCandidate ? (
            <div className="flex flex-col gap-2 rounded-2xl p-3 ring-1 ring-ring">
              <p className="text-sm font-medium">{t("admin.rb.candidate")}</p>
              <div className={box} style={checkerboard}>
                <img src={`${API_URL}${base}/image?candidate=1&v=${v}`} alt="" className="size-full object-contain" />
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => run(() => api("POST", `${base}/image/accept`)).then(() => setV(Date.now()))}>
                  {t("admin.rb.accept")}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => run(() => api("DELETE", `${base}/image/candidate`))}>
                  {t("admin.rb.discard")}
                </Button>
              </div>
            </div>
          ) : null}
          <div className="rounded-2xl bg-secondary p-3 text-xs text-secondary-foreground">{t("admin.rb.photoHonest")}</div>
          <details className="text-xs text-muted-foreground">
            <summary className="cursor-pointer">{t("admin.rb.briefShow")}</summary>
            <pre className="mt-2 whitespace-pre-wrap rounded-2xl bg-muted p-3">{recipe.imageBrief}</pre>
          </details>
        </div>
      </div>
    </Card>
  );
}
