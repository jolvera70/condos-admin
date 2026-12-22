// lib/units.ts — UI-PERSONAL V-1 (ui-op-cond.md): reglas puras de Unidades (orden natural, búsqueda y validación del
// identificador contra TODAS las unidades del condominio, incluidas las dadas de baja).
import { normalize } from "./boards";
import { naturalCompare } from "./charges";

export type UnitDto = {
  id: string; identifier?: string | null; ownerName?: string | null; residentUserId?: string | null;
  committeeMember?: boolean | null; status?: string | null;
};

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
