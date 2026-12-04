/** Barra lateral do painel (bloco shadcn "sidebar-07"): marca no topo, Conteúdos, Consulta e utilizador em baixo. */
import type { ComponentProps } from "react";
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarRail } from "@/components/ui/sidebar";
import { NavMain } from "@/components/nav-main";
import { NavLookup } from "@/components/nav-lookup";
import { NavUser } from "@/components/nav-user";
import { useT } from "@/i18n";

type Props = ComponentProps<typeof Sidebar> & { path: string; user: { name: string; email: string }; onSignOut: () => void };

export function AppSidebar({ path, user, onSignOut, ...props }: Props) {
  const t = useT();
  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <a href="#/">
                <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-white ring-1 ring-sidebar-border">
                  <img src="/logo-mark.png" alt="" className="size-6 object-contain" />
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-heading text-base font-extrabold text-primary">Nutaveo</span>
                  <span className="truncate text-xs text-muted-foreground">{t("admin.title")}</span>
                </div>
              </a>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain path={path} />
        <NavLookup path={path} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={user} onSignOut={onSignOut} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
