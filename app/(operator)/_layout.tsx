// app/(operator)/_layout.tsx
import { usePathname } from "expo-router";
import React from "react";
import { SidebarShell } from "../../components/SidebarShell";
import { makeIsActive, OPERATOR_NAV } from "../../lib/nav";
import { useApp } from "../../lib/store";

export default function OperatorLayout() {
  const pathname = usePathname();
  const { me, logout } = useApp();
  const displayName = (me as any)?.name ?? me?.email ?? "";

  return (
    <SidebarShell
      navItems={OPERATOR_NAV}
      isActive={makeIsActive(pathname, "(operator)")}
      roleLabel="Operador"
      displayName={displayName}
      logout={logout}
      loading={!me}
    />
  );
}
