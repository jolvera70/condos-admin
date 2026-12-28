// app/(company)/_layout.tsx
// UI-SUPERADMIN (§2.1): el SUPERADMIN usa estas mismas pantallas con la empresa activa (useActiveOrg), su menú
// (SUPERADMIN_NAV) y el selector de empresa. Para cualquier otro rol todo sigue igual (COMPANY_NAV, org de la sesión).
import { usePathname } from "expo-router";
import React from "react";
import { SidebarShell } from "../../components/SidebarShell";
import { OrgSwitcher } from "../../components/admin/OrgSwitcher";
import { isSuperadmin, sessionOrgId } from "../../lib/activeOrg";
import { COMPANY_NAV, SUPERADMIN_NAV, SUPERADMIN_ROLE_LABEL, companyRoleLabel, makeIsActive } from "../../lib/nav";
import { Role, highestRoleInOrg } from "../../lib/rbac";
import { useApp } from "../../lib/store";

export default function CompanyLayout() {
  const pathname = usePathname();
  const { me, logout } = useApp();
  const displayName = (me as any)?.name ?? me?.email ?? "";

  if (isSuperadmin(me)) {
    return (
      <SidebarShell navItems={SUPERADMIN_NAV} isActive={makeIsActive(pathname, "superadmin")} roleLabel={SUPERADMIN_ROLE_LABEL}
        displayName={displayName} logout={logout} sidebarTop={({ closeDrawer }) => <OrgSwitcher onChosen={closeDrawer} />} loading={!me} />
    );
  }

  // orgId de la sesión (la primera org del usuario), igual que el resto de pantallas de la empresa.
  const orgId = sessionOrgId(me);
  const myRole: Role = highestRoleInOrg(me, orgId);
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
