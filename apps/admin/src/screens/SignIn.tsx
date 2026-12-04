/** Entrar no painel com a mesma conta da app (email + palavra-passe). */
import { useState, type FormEvent } from "react";
import type { MessageKey } from "@nutaveo/i18n";
import { api, ApiError } from "@/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useT } from "@/i18n";
import { ThemeToggle } from "@/components/theme-toggle";

function errorKey(e: unknown): MessageKey {
  if (!(e instanceof ApiError)) return "error.generic";
  if (e.status === 429) return "error.tooMany";
  if (e.code === "EMAIL_NOT_VERIFIED") return "error.emailNotVerified";
  if (e.status === 401 || e.code.startsWith("INVALID")) return "error.invalidCredentials";
  return "error.generic";
}

export function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const t = useT();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("POST", "/auth/sign-in/email", { email, password });
      onSignedIn();
    } catch (err) {
      setError(errorKey(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative flex min-h-svh items-center justify-center p-6">
      <ThemeToggle className="absolute right-4 top-4" />
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-3xl bg-card p-8 shadow-sm ring-1 ring-border">
        <img src="/logo.png" alt="Nutaveo" className="mx-auto h-10 w-auto" />
        <h1 className="text-center text-xl">{t("admin.signInTitle")}</h1>
        <label className="block space-y-1 text-sm font-medium">
          <span>{t("auth.email")}</span>
          <Input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="block space-y-1 text-sm font-medium">
          <span>{t("auth.password")}</span>
          <Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {t(error)}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={busy}>
          {t("auth.signIn")}
        </Button>
      </form>
    </main>
  );
}

export function NoAccess({ onSignOut }: { onSignOut: () => void }) {
  const t = useT();
  return (
    <main className="relative flex min-h-svh items-center justify-center p-6">
      <ThemeToggle className="absolute right-4 top-4" />
      <div className="w-full max-w-sm space-y-4 rounded-3xl bg-card p-8 text-center shadow-sm ring-1 ring-border">
        <img src="/logo.png" alt="Nutaveo" className="mx-auto h-10 w-auto" />
        <h1 className="text-xl">{t("admin.noAccessTitle")}</h1>
        <p className="text-sm text-muted-foreground">{t("admin.noAccessBody")}</p>
        <Button variant="outline" onClick={onSignOut}>
          {t("auth.signOut")}
        </Button>
      </div>
    </main>
  );
}
