// lib/boards.ts — UI-CONDOMINIOS (condominios-ui.md §A3.1): lógica pura de la pantalla Condominios. Une la lista de
// condominios con la cobranza del mes (`/billing/stats/summary` byBoard) y las tareas a hoy (`/board/reports` byBoard)
// por `boardId`; búsqueda sin acentos, orden y validación del nombre. Sin React, para probarla con Jest.
import type { BoardSummaryDto } from "./types/api";

export type BoardStatus = "ACTIVE" | "ARCHIVED";

export type BoardItem = {
  id: string;
  orgId?: string;
  name: string;
  description: string;
  supervisorUserId: string;
  supervisorName: string;
  archived: boolean;
};

/** Tareas por condominio de `/board/reports` (S9-05 BE-9.5-1). */
export type BoardWorkDto = { boardId: string; open?: number; inProgress?: number; overdue?: number };

export type BoardVm = BoardItem & {
  /** Unidades con cuota este mes; null = "—" (sin cuotas o sin dato). */
  units: number | null;
  /** % de cobranza del mes; null = "—". */
  collectionRate: number | null;
  pendingPayments: number;
  /** Tareas abiertas a hoy; null = "—" (archivado o sin dato). */
  open: number | null;
  overdue: number | null;
};

export type BoardSort = "name" | "collection" | "overdue";
export const BOARD_SORTS: { value: BoardSort; label: string }[] = [
  { value: "name", label: "Nombre (A–Z)" },
  { value: "collection", label: "Menor cobranza" },
  { value: "overdue", label: "Más tareas vencidas" },
];
export const isBoardSort = (v: unknown): v is BoardSort => BOARD_SORTS.some((s) => s.value === v);

export const NAME_MIN = 3;
export const NAME_MAX = 80;
export const DESCRIPTION_MAX = 200;

/** Minúsculas, sin acentos y sin espacios sobrantes (para buscar y comparar nombres). */
export function normalize(s: string | null | undefined): string {
  return (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** Respuesta de `/board/boards` (lista o página) → condominios; sin id se descarta, sin nombre → "Condominio sin nombre". */
export function toBoardItems(raw: unknown): BoardItem[] {
  const list: any[] = Array.isArray(raw) ? raw : ((raw as any)?.content ?? []);
  return list
    .filter((b) => b && (b.id ?? b.boardId))
    .map((b) => ({
      id: String(b.id ?? b.boardId),
      orgId: b.orgId,
      name: String(b.name ?? "").trim() || "Condominio sin nombre",
      description: String(b.description ?? "").trim(),
      supervisorUserId: String(b.supervisorUserId ?? ""),
      supervisorName: String(b.supervisorName ?? "").trim(),
      archived: b.status === "ARCHIVED",
    }));
}

/**
 * Une condominios, cobranza y tareas por `boardId`. Faltantes → null ("—"). Un archivado no opera: "—" en todo.
 * Unidades en 0 cuentan como "sin cuotas este mes" (null).
 */
export function joinBoardRows(
  boards: BoardItem[],
  billing: BoardSummaryDto[] | null | undefined,
  work: BoardWorkDto[] | null | undefined,
): BoardVm[] {
  const bill = new Map<string, BoardSummaryDto>();
  for (const s of billing ?? []) bill.set(String(s.boardId), s);
  const tasks = new Map<string, BoardWorkDto>();
  for (const w of work ?? []) tasks.set(String(w.boardId), w);
  return boards.map((b) => {
    const s = b.archived ? undefined : bill.get(b.id);
    const w = b.archived ? undefined : tasks.get(b.id);
    const hasUnits = !!s && typeof s.units === "number" && s.units > 0;
    return {
      ...b,
      units: hasUnits ? s!.units : null,
      collectionRate: hasUnits && typeof s!.collectionRate === "number" ? s!.collectionRate : null,
      pendingPayments: s?.pendingPayments ?? 0,
      open: w ? w.open ?? 0 : null,
      overdue: w ? w.overdue ?? 0 : null,
    };
  });
}

/** Coincide por nombre, descripción o supervisor (sin acentos ni mayúsculas). */
export function matchesBoard(b: Pick<BoardItem, "name" | "description" | "supervisorName">, query: string): boolean {
  const q = normalize(query);
  if (!q) return true;
  return [b.name, b.description, b.supervisorName].some((f) => normalize(f).includes(q));
}

/** Orden: nombre (es); menor cobranza (los "—" al final); más vencidas. Empates por nombre. */
export function sortBoards(rows: BoardVm[], sort: BoardSort): BoardVm[] {
  const byName = (a: BoardVm, b: BoardVm) => a.name.localeCompare(b.name, "es");
  const out = [...rows];
  if (sort === "collection") {
    out.sort((a, b) => {
      if (a.collectionRate === null && b.collectionRate === null) return byName(a, b);
      if (a.collectionRate === null) return 1;
      if (b.collectionRate === null) return -1;
      return a.collectionRate - b.collectionRate || byName(a, b);
    });
  } else if (sort === "overdue") {
    out.sort((a, b) => (b.overdue ?? -1) - (a.overdue ?? -1) || byName(a, b));
  } else {
    out.sort(byName);
  }
  return out;
}

/**
 * Problema del nombre (o null si está bien). Compara sin mayúsculas ni acentos contra todos los condominios
 * (activos y archivados), excluyendo el que se edita.
 */
export function nameProblem(name: string, others: Pick<BoardItem, "id" | "name">[], editingId?: string | null): string | null {
  const n = name.replace(/\s+/g, " ").trim();
  if (!n) return "Escribe el nombre del condominio.";
  if (n.length < NAME_MIN) return `Usa al menos ${NAME_MIN} caracteres.`;
  if (n.length > NAME_MAX) return `Usa como máximo ${NAME_MAX} caracteres.`;
  const key = normalize(n);
  if (others.some((o) => o.id !== editingId && normalize(o.name) === key)) return "Ya tienes un condominio con este nombre.";
  return null;
}

/** "73 %" (entero) o "—". */
export function percentOrDash(rate: number | null): string {
  return rate === null ? "—" : `${Math.round(rate)} %`;
}
