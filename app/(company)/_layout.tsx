// app/(company)/_layout.tsx
import { usePathname } from "expo-router";
import React from "react";
import { SidebarShell } from "../../components/SidebarShell";
import { COMPANY_NAV, companyRoleLabel, makeIsActive } from "../../lib/nav";
import { Role, highestRoleInOrg } from "../../lib/rbac";
import { useApp } from "../../lib/store";

export default function CompanyLayout() {
  const pathname = usePathname();
  const { me, logout } = useApp();

  // orgId activo: por ahora se toma la primera org del usuario (igual que el resto de pantallas company).
  const orgId = me?.orgs?.[0]?.orgId ?? "";
  const myRole: Role = highestRoleInOrg(me, orgId);
  const displayName = (me as any)?.name ?? me?.email ?? "";

  return (
    <SidebarShell
      navItems={COMPANY_NAV}
      isActive={makeIsActive(pathname, "(company)")}
      roleLabel={companyRoleLabel(myRole)}
      displayName={displayName}
      logout={logout}
      loading={!me}
    />
  );
}
