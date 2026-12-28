// lib/platform.ts — UI-SUPERADMIN (ui-superadmin.md §3.0–3.4): lógica pura de Inicio de la plataforma y Empresas.
// Une /tenant, /user/users (todas las personas) y el total de condominios por empresa. Sin React, para Jest.
import { normalize } from "./boards";
import { PLATFORM_ORG_ID } from "./activeOrg";
import { isPendingInvite, type PersonDto } from "./people";

export type TenantStatus = "ACTIVE" | "SUSPENDED" | "ARCHIVED";
export type TenantDto = {
  id: string; name?: string | null; slug?: string | null; email?: string | null; phone?: string | null; address?: string | null;
  createdAt?: string | null; status?: string | null;
};
export type TenantVm = {
  id: string; name: string; slug: string; email: string; phone: string; address: string; createdAt: string | null;
  status: TenantStatus;
  /** null = no se pudo saber (falló la fuente o pasó el tope de empresas). */
  boards: number | null;
  admins: number | null;
  staff: number | null;
  residents: number | null;
  /** admins + staff + residents activos. */
  people: number | null;
  pendingInvites: number | null;
};

/** Máximo de empresas a las que se les pide el total de condominios (SA-BL-2). */
export const BOARD_COUNT_LIMIT = 50;

export function tenantStatusOf(s: unknown): TenantStatus {
  return s === "SUSPENDED" || s === "ARCHIVED" ? s : "ACTIVE";
}

/** Respuesta de /tenant (página o lista) → empresas; sin id se descarta y la plataforma nunca aparece. */
export function toTenants(raw: unknown): TenantDto[] {
  const list: any[] = Array.isArray(raw) ? raw : Array.isArray((raw as any)?.content) ? (raw as any).content : [];
  return list.filter((t) => t && t.id && String(t.id) !== PLATFORM_ORG_ID).map((t) => ({ ...t, id: String(t.id) }));
}

/** Empresas a las que se les cuenta condominios: activas y suspendidas, hasta el tope. */
export function boardCountTargets(tenants: TenantDto[]): string[] {
  return tenants.filter((t) => tenantStatusOf(t.status) !== "ARCHIVED").slice(0, BOARD_COUNT_LIMIT).map((t) => t.id);
}

/**
 * Une las tres fuentes. `users` o `boardCounts` en null = esa fuente falló (o no ha llegado): sus columnas quedan en null
 * ("—"). Solo cuentan las personas con acceso ACTIVE en esa empresa; el superadmin (org de la plataforma) nunca.
 */
export function joinTenants(tenants: TenantDto[], users: PersonDto[] | null, boardCounts: Record<string, number> | null): TenantVm[] {
  type Acc = { admins: number; staff: number; residents: number; pending: number };
  const per = new Map<string, Acc>();
  if (users) {
    for (const u of users) {
      for (const o of u?.orgs ?? []) {
        if (!o || String(o.orgId) === PLATFORM_ORG_ID) continue;
        const status = o.status === "SUSPENDED" || o.status === "ARCHIVED" ? o.status : "ACTIVE";
        if (status !== "ACTIVE") continue;
        const a = per.get(String(o.orgId)) ?? { admins: 0, staff: 0, residents: 0, pending: 0 };
        if (o.role === "ADMINISTRADOR") a.admins++;
        else if (o.role === "SUPERVISOR" || o.role === "OPERATIVO") a.staff++;
        else if (o.role === "CONDOMINO") a.residents++;
        else continue;
        const access = u.accessState === "INVITED" || u.accessState === "INVITE_EXPIRED" ? u.accessState : null;
        if (isPendingInvite({ status: "ACTIVE", access })) a.pending++;
        per.set(String(o.orgId), a);
      }
    }
  }
  return tenants.filter((t) => t.id !== PLATFORM_ORG_ID).map((t) => {
    const a = users ? per.get(t.id) ?? { admins: 0, staff: 0, residents: 0, pending: 0 } : null;
    const boards = boardCounts && typeof boardCounts[t.id] === "number" ? boardCounts[t.id] : null;
    return {
      id: t.id, name: String(t.name ?? "").trim() || "Empresa sin nombre", slug: String(t.slug ?? ""), email: String(t.email ?? ""),
      phone: String(t.phone ?? ""), address: String(t.address ?? ""), createdAt: t.createdAt ?? null, status: tenantStatusOf(t.status),
      boards,
      admins: a ? a.admins : null, staff: a ? a.staff : null, residents: a ? a.residents : null,
      people: a ? a.admins + a.staff + a.residents : null, pendingInvites: a ? a.pending : null,
    };
  });
}

/** "Administración Sol, S.A." → "administracion-sol-s-a" (minúsculas, sin acentos, guiones; máximo 40). */
export function slugify(name: string): string {
  return normalize(name).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/g, "");
}

export const SLUG_RE = /^[a-z0-9-]{3,40}$/;

/** Búsqueda local por nombre o correo, sin acentos ni mayúsculas. */
export function matchesTenant(t: Pick<TenantVm, "name" | "email">, term: string): boolean {
  const q = normalize(term);
  return !q || normalize(t.name).includes(q) || normalize(t.email).includes(q);
}

export type TenantSort = "name" | "boards" | "recent";
export const TENANT_SORTS: { value: TenantSort; label: string }[] = [
  { value: "name", label: "Nombre A–Z" }, { value: "boards", label: "Más condominios" }, { value: "recent", label: "Más recientes" },
];
export function sortTenants<T extends Pick<TenantVm, "name" | "boards" | "createdAt">>(list: T[], sort: TenantSort): T[] {
  const byName = (a: T, b: T) => a.name.localeCompare(b.name, "es");
  const xs = [...list];
  if (sort === "boards") return xs.sort((a, b) => (b.boards ?? -1) - (a.boards ?? -1) || byName(a, b));
  if (sort === "recent") return xs.sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")) || byName(a, b));
  return xs.sort(byName);
}

/** ¿Ya existe otra empresa con ese nombre? (sin acentos ni mayúsculas) */
export function tenantNameTaken(name: string, tenants: { id: string; name: string }[], exceptId?: string): boolean {
  const n = normalize(name);
  return !!n && tenants.some((t) => t.id !== exceptId && normalize(t.name) === n);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export type TenantForm = { name: string; email: string; phone: string; address: string; slug: string };
/** Errores del formulario de empresa (§3.4). `slug` solo se valida al crear. */
export function tenantFormProblems(f: TenantForm, tenants: { id: string; name: string }[], opts: { creating: boolean; exceptId?: string }) {
  const name = f.name.replace(/\s+/g, " ").trim();
  const email = f.email.trim().toLowerCase();
  return {
    name: !name ? "Escribe el nombre de la empresa." : name.length < 3 ? "Usa al menos 3 caracteres."
      : name.length > 80 ? "Usa como máximo 80 caracteres." : tenantNameTaken(name, tenants, opts.exceptId) ? "Ya existe una empresa con este nombre." : null,
    email: !email ? "Escribe el correo de contacto." : !EMAIL_RE.test(email) || email.length > 120 ? "Escribe un correo válido, por ejemplo contacto@empresa.com." : null,
    phone: f.phone.trim().length > 30 ? "Usa como máximo 30 caracteres." : null,
    address: f.address.trim().length > 200 ? "Usa como máximo 200 caracteres." : null,
    slug: !opts.creating ? null : SLUG_RE.test(f.slug) ? null : "Solo minúsculas, números y guiones (3 a 40).",
  };
}

/** KPIs de Inicio (§3.1). null = no se pudo saber. */
export function platformKpis(rows: TenantVm[]) {
  const live = rows.filter((t) => t.status !== "ARCHIVED");
  const active = rows.filter((t) => t.status === "ACTIVE");
  const sum = (k: "boards" | "people" | "pendingInvites") => live.some((t) => t[k] === null) ? null : live.reduce((s, t) => s + (t[k] ?? 0), 0);
  return {
    active: active.length,
    suspended: rows.filter((t) => t.status === "SUSPENDED").length,
    archived: rows.filter((t) => t.status === "ARCHIVED").length,
    boards: sum("boards"),
    boardTenants: live.length,
    people: sum("people"),
    pending: sum("pendingInvites"),
    noAdmin: active.some((t) => t.admins === null) ? null : active.filter((t) => t.admins === 0).length,
  };
}

export type Attention = { kind: "no-admin" | "pending" | "suspended"; tenant: TenantVm };
/** "Necesita atención" (máximo 5): sin administrador, invitaciones pendientes y suspendidas. */
export function attentionItems(rows: TenantVm[], max = 5): Attention[] {
  const byName = [...rows].sort((a, b) => a.name.localeCompare(b.name, "es"));
  const out: Attention[] = [
    ...byName.filter((t) => t.status === "ACTIVE" && t.admins === 0).map((t) => ({ kind: "no-admin" as const, tenant: t })),
    ...byName.filter((t) => t.status !== "ARCHIVED" && (t.pendingInvites ?? 0) > 0).map((t) => ({ kind: "pending" as const, tenant: t })),
    ...byName.filter((t) => t.status === "SUSPENDED").map((t) => ({ kind: "suspended" as const, tenant: t })),
  ];
  return out.slice(0, max);
}

/** Corre `fn` sobre `items` con concurrencia limitada (no truena si una falla: devuelve los errores aparte). */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (x: T) => Promise<R>): Promise<{ ok: Map<T, R>; failed: T[] }> {
  const ok = new Map<T, R>();
  const failed: T[] = [];
  let i = 0;
  const worker = async () => {
    while (i < items.length) {
      const x = items[i++];
      try { ok.set(x, await fn(x)); } catch { failed.push(x); }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return { ok, failed };
}
