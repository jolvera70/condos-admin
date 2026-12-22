// lib/nav.ts — S7 (§D7.1): navegación por rol en un solo lugar. La usan (company), (operator) y (ops), para que
// "Mis tareas" se vea dentro del AppShell del rol con la misma navegación.
import type { NavItem } from "@/theme";

export const COMPANY_NAV: NavItem[] = [
  { label: "Inicio", route: "/(company)", icon: "home-outline" },
  { label: "Condominios", route: "/(company)/boards", icon: "business-outline" },
  // TAREAS-ORG: todas las tareas de los condominios (ADMINISTRADOR y SUPERVISOR; el operativo usa "Mis tareas").
  { label: "Tareas", route: "/(company)/org-tasks", icon: "checkmark-done-outline" },
  { label: "Mis tareas", route: "/(ops)/tasks", icon: "checkbox-outline" },
  { label: "Usuarios", route: "/(company)/users", icon: "people-outline" },
  { label: "Reportes", route: "/(company)/reports", icon: "bar-chart-outline" },
];

// UI-PERSONAL: "Domicilios" → "Unidades" (OC-3); sin "Configuración" (OC-1, decisión de Jorge 2026-12-22).
export const OPERATOR_NAV: NavItem[] = [
  { label: "Inicio", route: "/(operator)", icon: "home-outline" },
  { label: "Mis tareas", route: "/(ops)/tasks", icon: "checkbox-outline" },
  { label: "Unidades", route: "/(operator)/unidades", icon: "home-outline" },
  { label: "Incidencias", route: "/(operator)/incidencias", icon: "construct-outline" },
  { label: "Pagos", route: "/(operator)/pagos", icon: "card-outline" },
  { label: "Egresos", route: "/(operator)/egresos", icon: "wallet-outline" },
  { label: "Comunicados", route: "/(operator)/comunicados", icon: "megaphone-outline" },
  { label: "Reservas", route: "/(operator)/reservas", icon: "calendar-outline" },
];

/** Ítem activo según la ruta actual (grupo de rutas fuera; la raíz del grupo es "/"). */
export function makeIsActive(pathname: string, group: "(company)" | "(operator)") {
  return (route: string) => {
    const path = route.replace(`/${group}`, "").replace("/(ops)", "") || "/";
    if (path === "/") return pathname === `/${group}` || pathname === "/" || pathname === "";
    // S3-17: las pantallas de un condominio (board-*, datos de pago) cuelgan de "Condominios".
    if (group === "(company)" && path === "/boards" && /^\/board-/.test(pathname)) return true;
    return pathname === path || pathname.startsWith(`${path}/`);
  };
}

export function companyRoleLabel(role: string): string {
  return role === "SUPERVISOR" ? "Supervisor de empresa"
    : role === "ADMINISTRADOR" ? "Administrador de empresa"
      : role === "SUPERADMIN" ? "Superadmin" : "Operador";
}
