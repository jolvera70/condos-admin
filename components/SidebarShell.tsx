// components/SidebarShell.tsx
// S3-02: misma API pública de siempre; por dentro usa el AppShell del sistema de diseño (@/theme).
import { AuthStorage } from "@/lib/auth";
import { AppShell, type NavItem } from "@/theme";
import { useRouter } from "expo-router";
import React from "react";

export type { NavItem };

export function SidebarShell({
  navItems,
  isActive,
  roleLabel,
  displayName,
  logout,
  onPressProfile,
  bottomTabs,
  sidebarTop,
  loading,
}: {
  navItems: NavItem[];
  isActive: (route: string) => boolean;
  roleLabel: string;
  displayName: string;
  logout: () => void;
  onPressProfile?: () => void;
  bottomTabs?: NavItem[];
  sidebarTop?: React.ReactNode | ((api: { closeDrawer: () => void }) => React.ReactNode);
  loading?: boolean;
}) {
  const router = useRouter();
  return (
    <AppShell
      navItems={navItems}
      isActive={isActive}
      roleLabel={roleLabel}
      displayName={displayName}
      onPressProfile={onPressProfile}
      bottomTabs={bottomTabs}
      sidebarTop={sidebarTop}
      loading={loading}
      onNavigate={(route) => router.push(route as any)}
      logout={async () => {
        // S3-02 (Seguridad): borrar el token del almacenamiento además del store, y volver al login.
        await AuthStorage.clear();
        logout();
        router.replace("/login" as any);
      }}
    />
  );
}
