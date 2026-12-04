import { ChevronRight } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@/components/ui/sidebar";
import { contentSections, homeIcon as Home } from "@/nav";
import { useT } from "@/i18n";

export function NavMain({ path }: { path: string }) {
  const t = useT();
  return (
    <SidebarGroup>
      <SidebarGroupLabel>{t("admin.groupContent")}</SidebarGroupLabel>
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton asChild tooltip={t("admin.home")} isActive={path === ""}>
            <a href="#/">
              <Home />
              <span>{t("admin.home")}</span>
            </a>
          </SidebarMenuButton>
        </SidebarMenuItem>
        {contentSections.map((s) => {
          const open = path === s.key || path.startsWith(`${s.key}/`);
          return (
            <Collapsible key={s.key} asChild defaultOpen={open || s.pages.length > 0} className="group/collapsible">
              <SidebarMenuItem>
                <CollapsibleTrigger asChild>
                  <SidebarMenuButton tooltip={t(s.title)} isActive={open}>
                    <s.icon />
                    <span>{t(s.title)}</span>
                    <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                  </SidebarMenuButton>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <SidebarMenuSub>
                    {s.pages.map((p) => (
                      <SidebarMenuSubItem key={p.path}>
                        <SidebarMenuSubButton asChild isActive={path === p.path}>
                          <a href={`#/${p.path}`}>
                            <span>{t(p.title)}</span>
                          </a>
                        </SidebarMenuSubButton>
                      </SidebarMenuSubItem>
                    ))}
                    {s.pages.some((p) => p.screen) ? null : (
                    <SidebarMenuSubItem>
                      <SidebarMenuSubButton asChild isActive={path === s.key}>
                        <a href={`#/${s.key}`} className="text-muted-foreground">
                          <span>
                            {t("admin.list")} · {t("admin.soon")}
                          </span>
                        </a>
                      </SidebarMenuSubButton>
                    </SidebarMenuSubItem>
                    )}
                  </SidebarMenuSub>
                </CollapsibleContent>
              </SidebarMenuItem>
            </Collapsible>
          );
        })}
      </SidebarMenu>
    </SidebarGroup>
  );
}
