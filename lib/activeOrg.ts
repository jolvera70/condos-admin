// lib/activeOrg.ts — UI-SUPERADMIN (ui-superadmin.md §2.2): de qué empresa son las pantallas de la empresa.
// Lógica pura (sin React) para probarla con Jest. El hook está en components/admin/useActiveOrg.tsx.
// Regla: solo el SUPERADMIN elige empresa (URL ?orgId= > la que recuerda el store). Cualquier otro rol usa SIEMPRE la
// de su sesión y la URL se ignora (el servidor también lo valida con el JWT).
import { extractRoles } from "./roles";

/** Org de la plataforma (SuperadminBootstrap.PLATFORM_ORG_ID): nunca es una empresa elegible. */
export const PLATFORM_ORG_ID = "000000000000000000000000";

const OBJECT_ID = /^[0-9a-f]{24}$/i;

/** ¿Es un id de empresa válido para elegir? (24 hex y no la plataforma) */
export function isSelectableOrgId(v: unknown): v is string {
  return typeof v === "string" && OBJECT_ID.test(v) && v !== PLATFORM_ORG_ID;
}

export function isSuperadmin(me: any): boolean {
  return extractRoles(me ?? undefined).includes("SUPERADMIN");
}

/** Org de la sesión (la primera del token), para cualquier rol. */
export function sessionOrgId(me: any): string {
  return String(me?.orgs?.[0]?.orgId ?? me?.orgId ?? "");
}

/**
 * Empresa activa. No superadmin → la de la sesión (la URL no cuenta). Superadmin → `?orgId=` si es válido; si no, la
 * guardada si es válida; si no, "" (sin empresa: la pantalla pide elegir una).
 */
export function pickActiveOrgId(opts: { superadmin: boolean; sessionOrg: string; param?: unknown; stored?: unknown }): string {
  if (!opts.superadmin) return opts.sessionOrg;
  const param = Array.isArray(opts.param) ? opts.param[0] : opts.param;
  if (isSelectableOrgId(param)) return param;
  if (isSelectableOrgId(opts.stored)) return opts.stored;
  return "";
}

/** A qué ruta lleva el selector de empresa desde la ruta actual (la misma sección; desde un condominio, a Condominios). */
export function switchTarget(pathname: string): string | null {
  if (pathname.startsWith("/admin")) return null; // Inicio y Empresas no dependen de la empresa activa
  if (/^\/board-/.test(pathname)) return "/(company)/boards";
  if (pathname === "/" || pathname === "") return "/(company)";
  return `/(company)${pathname}`;
}
