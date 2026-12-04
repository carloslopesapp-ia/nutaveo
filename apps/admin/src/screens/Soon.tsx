import type { MessageKey } from "@nutaveo/i18n";
import { Clock } from "lucide-react";
import { useT } from "@/i18n";

export function Soon({ title }: { title: MessageKey }) {
  const t = useT();
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-3xl bg-card p-10 text-center ring-1 ring-border">
      <Clock className="size-8 text-primary" />
      <h2 className="text-lg">{t(title)}</h2>
      <p className="max-w-md text-sm text-muted-foreground">{t("admin.soonBody")}</p>
    </div>
  );
}
