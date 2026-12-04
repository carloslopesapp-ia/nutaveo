/** Botão sol/lua: troca entre tema claro e escuro e lembra a escolha neste browser. */
import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n";

const KEY = "nutaveo.admin.theme";

/** Na 1.ª visita segue o sistema; depois, a última escolha. */
export function initialDark(): boolean {
  const saved = localStorage.getItem(KEY);
  return saved ? saved === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function applyTheme(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
}

export function ThemeToggle({ className }: { className?: string }) {
  const t = useT();
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  useEffect(() => applyTheme(dark), [dark]);
  const label = dark ? t("admin.themeLight") : t("admin.themeDark");
  return (
    <Button
      variant="ghost"
      size="icon"
      className={className}
      aria-label={label}
      title={label}
      onClick={() => {
        localStorage.setItem(KEY, dark ? "light" : "dark");
        setDark(!dark);
      }}
    >
      {dark ? <Sun /> : <Moon />}
    </Button>
  );
}
