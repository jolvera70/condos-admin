// app/(ops)/_layout.tsx
// S3-02 (criterio de Seguridad): (ops) solo para el staff que la usa; el resto se redirige a su inicio.
// S7 (§D7.1): "Mis tareas" se muestra dentro del AppShell del rol (sin TopBar propia): ADMINISTRADOR/SUPERVISOR con
// la navegación de (company) y OPERATIVO con la de (operator).
import { SidebarShell } from "@/components/SidebarShell";
import { COMPANY_NAV, companyRoleLabel, makeIsActive, OPERATOR_NAV } from "@/lib/nav";
import { highestRole, landingRouteFor } from "@/lib/roles";
import { useApp } from "@/lib/store";
import { Redirect, usePathname } from "expo-router";
import RoleGate from "../../components/RoleGate";

export default function OpsLayout() {
  const { me, logout } = useApp();
  const pathname = usePathname();
  const role = highestRole(me as any) ?? "";
  const operator = role === "OPERATIVO";
  return (
    <RoleGate allow={["SUPERADMIN", "ADMINISTRADOR", "SUPERVISOR", "OPERATIVO"]} fallback={<Redirect href={landingRouteFor(me) as any} />}>
      <SidebarShell
        navItems={operator ? OPERATOR_NAV : COMPANY_NAV}
        isActive={makeIsActive(pathname, operator ? "(operator)" : "(company)")}
        roleLabel={operator ? "Operador" : companyRoleLabel(role)}
        displayName={(me as any)?.name ?? me?.email ?? ""}
        logout={logout}
        loading={!me}
      />
    </RoleGate>
  );
}
