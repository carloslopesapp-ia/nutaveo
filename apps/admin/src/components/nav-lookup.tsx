import { SidebarGroup, SidebarGroupLabel, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { lookupLinks } from "@/nav";
import { useT } from "@/i18n";

export function NavLookup({ path }: { path: string }) {
  const t = useT();
  return (
    <SidebarGroup className="group-data-[collapsible=icon]:hidden">
      <SidebarGroupLabel>{t("admin.groupLookup")}</SidebarGroupLabel>
      <SidebarMenu>
        {lookupLinks.map((l) => (
          <SidebarMenuItem key={l.key}>
            <SidebarMenuButton asChild isActive={path === l.key}>
              <a href={`#/${l.key}`}>
                <l.icon />
                <span>{t(l.title)}</span>
              </a>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
    </SidebarGroup>
  );
}
