// lib/people.ts — UI-USUARIOS (condominios-ui.md §B3.1): lógica pura de la pantalla Usuarios. El rol y el estado
// salen SIEMPRE de la asignación de ESTA organización (nunca de `roles[0]`); un rol desconocido es null ("Sin rol",
// solo lectura). Quién puede actuar sobre quién replica la matriz del servidor (lib/rbac.allowedRoleOptionsFor).
// Sin React, para probarla con Jest.
import { Role, allowedRoleOptionsFor, highestRoleInOrg } from "./rbac";
import { normalize } from "./boards";
import { residentIds } from "./units";

export type UserStatus = "ACTIVE" | "SUSPENDED" | "ARCHIVED";
export type PersonDto = { id: string; fullName?: string | null; email?: string | null; roles?: string[]; orgs?: { orgId: string; role?: string | null; status?: string | null }[] };
export type UnitInfo = { boardId: string; boardName: string; identifier: string };

const ROLES: Role[] = ["SUPERADMIN", "ADMINISTRADOR", "SUPERVISOR", "OPERATIVO", "CONDOMINO"];
const STAFF: Role[] = ["SUPERADMIN", "ADMINISTRADOR", "SUPERVISOR", "OPERATIVO"];
export const STAFF_ASSIGNABLE: Role[] = ["ADMINISTRADOR", "SUPERVISOR", "OPERATIVO"];

/** Rol de la persona en esta org; null si no tiene asignación o el rol no se reconoce. */
export function roleInOrg(u: PersonDto, orgId: string): Role | null {
  const r = u.orgs?.find((o) => o.orgId === orgId)?.role;
  return r && (ROLES as string[]).includes(r) ? (r as Role) : null;
}

/** Estado en esta org; sin dato → ACTIVE; desconocido → ACTIVE (el servidor solo conoce estos tres). */
export function statusInOrg(u: PersonDto, orgId: string): UserStatus {
  const s = u.orgs?.find((o) => o.orgId === orgId)?.status;
  return s === "SUSPENDED" || s === "ARCHIVED" ? s : "ACTIVE";
}

export const isStaff = (role: Role | null) => role === null || STAFF.includes(role);

/** ¿El usuario de la sesión es esta persona? */
export function isSelf(me: { id?: string | null } | null | undefined, userId: string): boolean {
  return !!me?.id && me.id === userId;
}

/**
 * ¿Puedo editar / cambiar rol / suspender / desactivar a esta persona? Misma matriz que el servidor:
 * ADMINISTRADOR → SUPERVISOR/OPERATIVO/CONDOMINO; SUPERVISOR → OPERATIVO/CONDOMINO; nadie sobre sí mismo;
 * un rol desconocido nunca.
 */
export function canActOn(me: any, orgId: string, target: { id: string; role: Role | null }): boolean {
  if (isSelf(me, target.id) || target.role === null) return false;
  if (target.role === "SUPERADMIN") return false;
  return allowedRoleOptionsFor(me, orgId).includes(target.role);
}

/** Roles de personal que puedo asignar (invitar o cambiar rol). Nunca CONDOMINO desde aquí. */
export function staffRoleOptions(me: any, orgId: string): Role[] {
  return allowedRoleOptionsFor(me, orgId).filter((r) => STAFF_ASSIGNABLE.includes(r));
}

/** El servidor solo deja reactivar a un desactivado (ARCHIVED → ACTIVE) a SUPERADMIN (UserService.validateTransition). */
export function canReactivate(me: any, orgId: string, status: UserStatus): boolean {
  if (status === "SUSPENDED") return true;
  return status === "ARCHIVED" && highestRoleInOrg(me, orgId) === "SUPERADMIN";
}

/** Persona con acceso (S10-03: cualquiera de `residentUserIds`) → condominio y unidad, a partir de las unidades de cada condominio. */
export function unitIndex(boards: { id: string; name: string }[], unitsByBoard: Record<string, any[] | undefined>): Map<string, UnitInfo> {
  const map = new Map<string, UnitInfo>();
  for (const b of boards) {
    for (const u of unitsByBoard[b.id] ?? []) {
      for (const id of residentIds(u)) {
        if (!map.has(id)) map.set(id, { boardId: b.id, boardName: b.name, identifier: String(u.identifier ?? "").trim() });
      }
    }
  }
  return map;
}

export type StatusFilter = "active" | "suspended" | "archived" | "all";
export const NO_UNIT = "__none__";
export type PeopleFilter = { tab: "staff" | "condominos"; search: string; role: string; board: string; status: StatusFilter };

export type PersonVm = { id: string; name: string; email: string; role: Role | null; status: UserStatus; unit: UnitInfo | null };

export function toPeople(list: PersonDto[], orgId: string, units: Map<string, UnitInfo>): PersonVm[] {
  return list
    .filter((u) => u && u.id)
    .map((u) => ({
      id: String(u.id),
      name: String(u.fullName ?? "").trim(),
      email: String(u.email ?? "").trim(),
      role: roleInOrg(u, orgId),
      status: statusInOrg(u, orgId),
      unit: units.get(String(u.id)) ?? null,
    }))
    .sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email, "es"));
}

export function matchesStatus(s: UserStatus, f: StatusFilter): boolean {
  if (f === "all") return s !== "ARCHIVED"; // "Todos" = con acceso o suspendidos; los desactivados tienen su filtro
  if (f === "active") return s === "ACTIVE";
  if (f === "suspended") return s === "SUSPENDED";
  return s === "ARCHIVED";
}

/** Filtra por pestaña, búsqueda (nombre o correo, sin acentos), rol o condominio y estado. */
export function filterPeople(people: PersonVm[], f: PeopleFilter): PersonVm[] {
  const q = normalize(f.search);
  return people.filter((p) => {
    if (f.tab === "staff" ? !isStaff(p.role) : p.role !== "CONDOMINO") return false;
    if (!matchesStatus(p.status, f.status)) return false;
    if (q && !normalize(p.name).includes(q) && !normalize(p.email).includes(q)) return false;
    if (f.tab === "staff" && f.role && p.role !== f.role) return false;
    if (f.tab === "condominos" && f.board) {
      if (f.board === NO_UNIT ? p.unit !== null : p.unit?.boardId !== f.board) return false;
    }
    return true;
  });
}

/** Personas con acceso (no desactivadas) por pestaña, para el número de cada pestaña. */
export function tabCounts(people: PersonVm[]): { staff: number; condominos: number } {
  const live = people.filter((p) => p.status !== "ARCHIVED");
  return { staff: live.filter((p) => isStaff(p.role)).length, condominos: live.filter((p) => p.role === "CONDOMINO").length };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export function emailProblem(email: string, people: { id: string; email: string }[], exceptId?: string): string | null {
  const e = email.trim().toLowerCase();
  if (!e) return "Escribe el correo.";
  if (!EMAIL_RE.test(e)) return "Escribe un correo válido, por ejemplo nombre@empresa.com.";
  if (people.some((p) => p.id !== exceptId && p.email.toLowerCase() === e)) return "Esta persona ya tiene acceso.";
  return null;
}

export function fullNameProblem(name: string): string | null {
  const n = name.replace(/\s+/g, " ").trim();
  if (!n) return "Escribe el nombre completo.";
  if (n.length < 3) return "Usa al menos 3 caracteres.";
  if (n.length > 80) return "Usa como máximo 80 caracteres.";
  return null;
}

export const ROLE_HELP: Record<string, string> = {
  ADMINISTRADOR: "Administra toda la empresa: condominios, cobranza y personas.",
  SUPERVISOR: "Ve los condominios que le asignes y da seguimiento a tareas y cobranza.",
  OPERATIVO: "Ve y atiende las tareas que le asignen.",
};
