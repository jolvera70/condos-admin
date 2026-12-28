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

// UI-SUPERADMIN (ui-superadmin.md §2.1): un solo menú en /admin/* y en (company)/*. Sin "Mis tareas" (el superadmin
// no tiene tareas asignadas). Las secciones de la empresa usan la empresa activa (components/admin/useActiveOrg).
export const SUPERADMIN_NAV: NavItem[] = [
  { label: "Inicio", route: "/admin", icon: "home-outline" },
  { label: "Empresas", route: "/admin/tenants", icon: "briefcase-outline" },
  { label: "Resumen de la empresa", route: "/(company)", icon: "speedometer-outline" },
  { label: "Condominios", route: "/(company)/boards", icon: "business-outline" },
  { label: "Tareas", route: "/(company)/org-tasks", icon: "checkmark-done-outline" },
  { label: "Usuarios", route: "/(company)/users", icon: "people-outline" },
  { label: "Reportes", route: "/(company)/reports", icon: "bar-chart-outline" },
];
export const SUPERADMIN_ROLE_LABEL = "Superadmin de la plataforma";

// UI-PERSONAL: "Domicilios" → "Unidades" (OC-3); sin "Configuración" (OC-1, decisión de Jorge 2026-12-22).
export const OPERATOR_NAV: NavItem[] = [
  { label: "Inicio", route: "/(operator)", icon: "home-outline" },
  { label: "Mis tareas", route: "/(ops)/tasks", icon: "checkbox-outline" },
  { label: "Unidades", route: "/(operator)/unidades", icon: "home-outline" },
  { label: "Incidencias", route: "/(operator)/operativo/incidencias", icon: "construct-outline" }, // S11-07 (ARQ-60b)
  { label: "Pagos", route: "/(operator)/pagos", icon: "card-outline" },
  { label: "Egresos", route: "/(operator)/egresos", icon: "wallet-outline" },
  { label: "Comunicados", route: "/(operator)/operativo/comunicados", icon: "megaphone-outline" }, // S11-04 (ARQ-60)
  { label: "Reservas", route: "/(operator)/operativo/reservas", icon: "calendar-outline" }, // S11-07 (ARQ-60b)
];

// UI-CONDOMINO (OC-1, decisión de Jorge 2026-12-22): el menú es el mismo para todos los condóminos; "Actas" y
// "Aprobaciones" del comité de vigilancia salen del menú (eran "Próximamente" sin función) y vuelven con OC-BL-3.
export const CONDOMINO_NAV: NavItem[] = [
  { label: "Inicio", route: "/(condomino)", icon: "home-outline" },
  { label: "Mis pagos", route: "/(condomino)/mis-pagos", icon: "card-outline" },
  { label: "Reservas", route: "/(condomino)/reservas", icon: "calendar-outline" },
  { label: "Incidencias", route: "/(condomino)/incidencias", icon: "construct-outline" },
  { label: "Comunicados", route: "/(condomino)/comunicados", icon: "megaphone-outline" },
  { label: "Finanzas del condominio", route: "/(condomino)/finanzas", icon: "pie-chart-outline" },
];

// S3-02: tab bar inferior del condómino en móvil (Inicio · Pagos · Reservas · Más).
export const CONDOMINO_TABS: NavItem[] = [
  { label: "Inicio", route: "/(condomino)", icon: "home-outline" },
  { label: "Pagos", route: "/(condomino)/mis-pagos", icon: "card-outline" },
  { label: "Reservas", route: "/(condomino)/reservas", icon: "calendar-outline" },
];

/** Ítem activo según la ruta actual (grupo de rutas fuera; la raíz del grupo es "/"). */
export function makeIsActive(pathname: string, group: "(company)" | "(operator)" | "superadmin"): (route: string) => boolean {
  // UI-SUPERADMIN: "Inicio" solo en /admin; "Empresas" en /admin/tenants; el resto con la regla de (company).
  if (group === "superadmin") {
    const company = makeIsActive(pathname, "(company)");
    const inAdmin = pathname === "/admin" || pathname.startsWith("/admin/");
    return (route: string) => {
      if (route === "/admin") return pathname === "/admin" || pathname === "/admin/";
      if (route.startsWith("/admin/")) return pathname === route || pathname.startsWith(`${route}/`);
      return !inAdmin && company(route);
    };
  }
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
