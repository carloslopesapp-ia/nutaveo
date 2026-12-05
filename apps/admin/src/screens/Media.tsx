/** Imagens e vídeos de um tipo de conteúdo: ver, carregar, trocar e tirar. */
import { useMemo, useRef, useState } from "react";
import { ImageOff, Loader2, Trash2, Upload } from "lucide-react";
import { MEDIA_LIMITS, mediaFormats, mediaPublicPath, mediaSlots, type MediaKind, type MediaType } from "@nutaveo/domain";
import type { MessageKey } from "@nutaveo/i18n";
import { API_URL, ApiError, api, upload } from "@/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLocale, useT } from "@/i18n";
import { useMedia } from "./useMedia";

const accept = (type: MediaType) => Object.keys(mediaFormats[type]).join(",");

export function Media({ kind }: { kind: MediaKind }) {
  const t = useT();
  const { locale } = useLocale();
  const { data, titles, error, reload } = useMedia(kind, locale);
  const [query, setQuery] = useState("");
  const [missingOnly, setMissingOnly] = useState(false);
  /** Muda a cada envio para o browser não mostrar a imagem antiga da cache. */
  const [version, setVersion] = useState(() => Date.now());

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.items ?? []).filter(
      (i) => (!missingOnly || Object.values(i.slots).some((v) => !v)) && (!q || (titles[i.slug] ?? i.slug).toLowerCase().includes(q) || i.slug.includes(q)),
    );
  }, [data, titles, query, missingOnly]);

  if (error)
    return (
      <p role="alert" className="text-sm text-destructive">
        {t("error.generic")}
      </p>
    );
  if (!data) return <Loader2 className="mx-auto mt-10 size-6 animate-spin text-primary" />;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <Input className="max-w-xs bg-card" placeholder={t("admin.search")} value={query} onChange={(e) => setQuery(e.target.value)} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-primary" checked={missingOnly} onChange={(e) => setMissingOnly(e.target.checked)} />
          {t("admin.filterMissing")}
        </label>
      </div>
      <p className="text-xs text-muted-foreground">{t("admin.mediaHint")}</p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((item) => (
          <article key={item.slug} className="flex flex-col gap-3 rounded-3xl bg-card p-4 ring-1 ring-border">
            <h3 className="font-heading text-base font-bold leading-snug">{titles[item.slug] ?? item.slug}</h3>
            <div className={Object.keys(mediaSlots[kind]).length > 1 ? "grid grid-cols-2 gap-3" : "grid gap-3"}>
              {Object.entries(mediaSlots[kind]).map(([slot, type]) => (
                <Slot
                  key={slot}
                  kind={kind}
                  slug={item.slug}
                  slot={slot}
                  type={type}
                  has={item.slots[slot] ?? false}
                  version={version}
                  onChanged={() => {
                    setVersion(Date.now());
                    reload();
                  }}
                />
              ))}
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

export function Slot(props: { kind: MediaKind; slug: string; slot: string; type: MediaType; has: boolean; version: number; onChanged: () => void }) {
  const { kind, slug, slot, type, has, version, onChanged } = props;
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const src = `${API_URL}${mediaPublicPath(kind, slug, slot)}?v=${version}`;
  const path = `/admin/media/${kind}/${slug}/${slot}`;

  async function send(file: File) {
    setError(null);
    if (!(file.type in mediaFormats[type])) return setError("admin.error.type");
    if (file.size > MEDIA_LIMITS[type]) return setError("admin.error.tooLarge");
    setBusy(true);
    try {
      await upload(path, file);
      onChanged();
    } catch (e) {
      setError(e instanceof ApiError && e.status === 413 ? "admin.error.tooLarge" : e instanceof ApiError && e.status === 415 ? "admin.error.type" : "error.generic");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(t("admin.removeConfirm"))) return;
    setBusy(true);
    try {
      await api("DELETE", path);
      onChanged();
    } catch {
      setError("error.generic");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-medium text-muted-foreground">{t(`admin.slot.${slot}` as MessageKey)}</span>
      <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-2xl bg-muted">
        {busy ? (
          <Loader2 className="size-5 animate-spin text-primary" />
        ) : has ? (
          type === "video" ? (
            <video src={src} className="size-full object-cover" muted controls preload="metadata" />
          ) : (
            <img src={src} alt="" className="size-full object-cover" loading="lazy" />
          )
        ) : (
          <span className="flex flex-col items-center gap-1 text-xs text-muted-foreground">
            <ImageOff className="size-5" />
            {t("admin.empty")}
          </span>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept={accept(type)}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void send(f);
        }}
      />
      <div className="flex gap-2">
        <Button size="sm" variant={has ? "outline" : "default"} className="flex-1" disabled={busy} onClick={() => input.current?.click()}>
          <Upload />
          {busy ? t("admin.uploading") : has ? t("admin.replace") : t("admin.upload")}
        </Button>
        {has && (
          <Button size="sm" variant="ghost" disabled={busy} onClick={remove} aria-label={t("admin.remove")} title={t("admin.remove")}>
            <Trash2 />
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {t(error)}
        </p>
      )}
    </div>
  );
}
