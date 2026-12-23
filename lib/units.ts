// lib/units.ts — UI-PERSONAL V-1 (ui-op-cond.md): reglas puras de Unidades (orden natural, búsqueda y validación del
// identificador contra TODAS las unidades del condominio, incluidas las dadas de baja).
import { normalize } from "./boards";
import { naturalCompare } from "./charges";

export type UnitDto = {
  id: string; identifier?: string | null; ownerName?: string | null;
  /** @deprecated S10-03: el primero de `residentUserIds`; solo para respuestas de un servidor previo. */
  residentUserId?: string | null;
  /** S10-03 (ARQ-68): personas con acceso a la unidad (máx. 4, mismos permisos). */
  residentUserIds?: string[] | null;
  committeeMember?: boolean | null; status?: string | null;
};

/** S10-03: tope de personas con acceso por unidad (decisión de Jorge, 2026-12-22; lo valida el servidor con 409). */
export const MAX_RESIDENTS = 4;

/** Personas con acceso (lista nueva o, si el servidor es previo, el campo viejo). Nunca null. */
export function residentIds(u: UnitDto | null | undefined): string[] {
  if (!u) return [];
  if (Array.isArray(u.residentUserIds)) return u.residentUserIds.filter(Boolean).map(String);
  return u.residentUserId ? [String(u.residentUserId)] : [];
}

/** Texto de la columna "Acceso": "Sin acceso" o "n de 4". */
export function accessLabel(u: UnitDto): string {
  const n = residentIds(u).length;
  return n === 0 ? "Sin acceso" : `${n} de ${MAX_RESIDENTS}`;
}

/** ¿Se puede dar acceso a una persona más? (unidad activa y con lugar) */
export const canAddResident = (u: UnitDto) => u.status !== "INACTIVE" && residentIds(u).length < MAX_RESIDENTS;

export const IDENTIFIER_MAX = 40;

export function sortUnits<T extends UnitDto>(list: T[]): T[] {
  return [...list].sort((a, b) => naturalCompare(a.identifier ?? "", b.identifier ?? ""));
}

export function matchesUnit(u: UnitDto, query: string): boolean {
  const q = normalize(query);
  if (!q) return true;
  return normalize(`${u.identifier ?? ""} ${u.ownerName ?? ""}`).includes(q);
}

export function identifierProblem(identifier: string, all: UnitDto[], editingId?: string | null): string | null {
  const v = identifier.trim();
  if (!v) return "Escribe el identificador de la unidad.";
  if (v.length > IDENTIFIER_MAX) return `Usa ${IDENTIFIER_MAX} caracteres o menos.`;
  const n = normalize(v);
  if (all.some((u) => u.id !== editingId && normalize(u.identifier ?? "") === n)) return "Ya existe una unidad con ese identificador en este condominio.";
  return null;
}

export const activeCountText = (n: number, board: string) => `${n} ${n === 1 ? "activa" : "activas"} en ${board}`;
