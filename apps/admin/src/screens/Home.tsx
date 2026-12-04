/** Início: um cartão por conteúdo com quantos já têm imagem/vídeo (como os 3 blocos do sidebar-07). */
import { useEffect, useState } from "react";
import { mediaKinds, type AdminMediaResponse, type MediaKind } from "@nutaveo/domain";
import { api } from "@/api";
import { contentSections } from "@/nav";
import { useT } from "@/i18n";

export function Home() {
  const t = useT();
  const [stats, setStats] = useState<Partial<Record<MediaKind, { done: number; total: number }>>>({});
  useEffect(() => {
    for (const kind of mediaKinds)
      api<AdminMediaResponse>("GET", `/admin/media/${kind}`).then((r) => {
        const total = r.items.reduce((n, i) => n + Object.keys(i.slots).length, 0);
        const done = r.items.reduce((n, i) => n + Object.values(i.slots).filter(Boolean).length, 0);
        setStats((s) => ({ ...s, [kind]: { done, total } }));
      }, () => {});
  }, []);

  return (
    <>
      <div className="grid auto-rows-min gap-4 md:grid-cols-3">
        {mediaKinds.map((kind) => {
          const section = contentSections.find((s) => s.key === kind)!;
          const st = stats[kind];
          const pct = st && st.total ? Math.round((st.done / st.total) * 100) : 0;
          return (
            <a key={kind} href={`#/${kind}/media`} className="flex flex-col gap-3 rounded-3xl bg-card p-5 ring-1 ring-border transition hover:ring-ring">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-2xl bg-secondary text-primary">
                  <section.icon className="size-5" />
                </div>
                <div>
                  <h2 className="text-base">{t(section.title)}</h2>
                  <p className="text-xs text-muted-foreground">{t("admin.media")}</p>
                </div>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
              </div>
              <p className="text-sm text-muted-foreground">{st ? t("admin.mediaDone", { done: st.done, total: st.total }) : "…"}</p>
            </a>
          );
        })}
      </div>
      <div className="flex-1 rounded-3xl bg-card p-6 ring-1 ring-border">
        <h2 className="mb-2 text-lg">{t("admin.title")}</h2>
        <p className="max-w-2xl text-sm text-muted-foreground">{t("admin.homeIntro")}</p>
      </div>
    </>
  );
}
