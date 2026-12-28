// app/admin/_layout.tsx
// S3-02 (U12 + criterio de Seguridad): las pantallas de superadmin viven en el segmento real /admin/* y van detrás de
// RoleGate: quien no es SUPERADMIN se redirige a su inicio. El backend sigue validando.
// UI-SUPERADMIN (§2.1): el mismo AppShell que la empresa, con SUPERADMIN_NAV y el selector de empresa arriba del menú.
import { Redirect, usePathname } from "expo-router";
import React from "react";
import RoleGate from "../../components/RoleGate";
import { SidebarShell } from "../../components/SidebarShell";
import { OrgSwitcher } from "../../components/admin/OrgSwitcher";
import { SUPERADMIN_NAV, SUPERADMIN_ROLE_LABEL, makeIsActive } from "../../lib/nav";
import { landingRouteFor } from "../../lib/roles";
import { useApp } from "../../lib/store";

export default function AdminLayout() {
  const pathname = usePathname();
  const { me, logout } = useApp();
  const displayName = (me as any)?.name ?? me?.email ?? "";
  return (
    <RoleGate allow={["SUPERADMIN"]} fallback={<Redirect href={landingRouteFor(me) as any} />}>
      <SidebarShell navItems={SUPERADMIN_NAV} isActive={makeIsActive(pathname, "superadmin")} roleLabel={SUPERADMIN_ROLE_LABEL}
        displayName={displayName} logout={logout} sidebarTop={({ closeDrawer }) => <OrgSwitcher onChosen={closeDrawer} />} loading={!me} />
    </RoleGate>
  );
}
