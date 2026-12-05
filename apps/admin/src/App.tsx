/** Painel admin: confirma o acesso e monta o layout "sidebar-07" (barra lateral + cabeçalho com breadcrumb). */
import { useCallback, useEffect, useState } from "react";
import type { AdminMe } from "@nutaveo/domain";
import { api, ApiError } from "@/api";
import { AppSidebar } from "@/components/app-sidebar";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { useT } from "@/i18n";
import { resolve } from "@/nav";
import { Home } from "@/screens/Home";
import { Media } from "@/screens/Media";
import { NoAccess, SignIn } from "@/screens/SignIn";
import { Soon } from "@/screens/Soon";
import { Categories } from "@/screens/recipes/Categories";
import { TagsManager } from "@/screens/recipes/TagsManager";
import { SupermarketsManager } from "@/screens/recipes/SupermarketsManager";
import { RecipeEditor } from "@/screens/recipes/RecipeEditor";
import { RecipeList } from "@/screens/recipes/RecipeList";
import { ExerciseEditor } from "@/screens/exercises/ExerciseEditor";
import { ExerciseList } from "@/screens/exercises/ExerciseList";
import { Loader2 } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";

const currentPath = () => location.hash.replace(/^#\/?/, "");

function usePath() {
  const [path, setPath] = useState(currentPath);
  useEffect(() => {
    const on = () => setPath(currentPath());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return path;
}

type State = { status: "loading" } | { status: "signedOut" } | { status: "forbidden" } | { status: "ok"; me: AdminMe };

export function App() {
  const t = useT();
  const path = usePath();
  const [state, setState] = useState<State>({ status: "loading" });

  const check = useCallback(() => {
    api<AdminMe>("GET", "/admin/me").then(
      (me) => setState({ status: "ok", me }),
      (e) => setState({ status: e instanceof ApiError && e.status === 403 ? "forbidden" : "signedOut" }),
    );
  }, []);
  useEffect(check, [check]);

  const signOut = useCallback(async () => {
    await api("POST", "/auth/sign-out", {}).catch(() => {});
    setState({ status: "signedOut" });
  }, []);

  if (state.status === "loading") return <Loader2 className="mx-auto mt-24 size-6 animate-spin text-primary" />;
  if (state.status === "signedOut") return <SignIn onSignedIn={check} />;
  if (state.status === "forbidden") return <NoAccess onSignOut={signOut} />;

  const { section, page, soon } = resolve(path);
  const editId = path.match(/^recipes\/edit\/(.+)$/)?.[1];
  const exerciseId = path.match(/^exercises\/edit\/(.+)$/)?.[1];
  return (
    <SidebarProvider>
      <AppSidebar path={path} user={state.me} onSignOut={signOut} />
      <SidebarInset>
        <header className="flex h-16 shrink-0 items-center gap-2 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
          <div className="flex items-center gap-2 px-4">
            <SidebarTrigger className="-ml-1" />
            <Separator orientation="vertical" className="mr-2 data-[orientation=vertical]:h-4" />
            <Breadcrumb>
              <BreadcrumbList>
                {section ? (
                  <>
                    <BreadcrumbItem className="hidden md:block">
                      <BreadcrumbLink href={`#/${section.pages[0]?.path ?? section.key}`}>{t(section.title)}</BreadcrumbLink>
                    </BreadcrumbItem>
                    <BreadcrumbSeparator className="hidden md:block" />
                    <BreadcrumbItem>
                      <BreadcrumbPage>{t(page ? page.title : "admin.list")}</BreadcrumbPage>
                    </BreadcrumbItem>
                  </>
                ) : (
                  <BreadcrumbItem>
                    <BreadcrumbPage>{t(soon ?? "admin.home")}</BreadcrumbPage>
                  </BreadcrumbItem>
                )}
              </BreadcrumbList>
            </Breadcrumb>
          </div>
          <ThemeToggle className="ml-auto mr-4" />
        </header>
        <div className="flex flex-1 flex-col gap-4 p-4 pt-0">
          {editId ? (
            <RecipeEditor id={editId} />
          ) : exerciseId ? (
            <ExerciseEditor id={exerciseId} />
          ) : page?.screen === "exercises" ? (
            <ExerciseList />
          ) : page?.screen === "exerciseCategories" ? (
            <Categories kind="exercise" />
          ) : page?.screen === "exerciseEquipment" ? (
            <Categories kind="equipment" />
          ) : page?.screen === "recipes" ? (
            <RecipeList />
          ) : page?.screen === "categories" ? (
            <Categories />
          ) : page?.screen === "meals" ? (
            <Categories kind="meal" />
          ) : page?.screen === "tags" ? (
            <TagsManager />
          ) : page?.screen === "stores" ? (
            <SupermarketsManager />
          ) : page?.media ? (
            <Media kind={page.media} />
          ) : soon ? (
            <Soon title={soon} />
          ) : (
            <Home />
          )}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
