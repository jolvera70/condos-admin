// lib/billingStats.ts
// S5-02 (S3-08): lógica pura del panel del administrador (periodos, delta vs. mes anterior, unión de condominios
// con el resumen de cobranza). Sin React, para probarla con Jest.
import type { BillingSummary, BoardSummaryDto, PaymentDto } from "./types/api";
import { toNumber } from "../theme/format";

const MONTHS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

/** Umbral de morosidad del panel (S3-08): más de 15 % → tono error. */
export const DELINQUENCY_THRESHOLD = 15;

/** "yyyy-MM" del mes actual en CDMX. */
export function currentPeriod(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit" })
    .formatToParts(now);
  const y = parts.find((p) => p.type === "year")?.value ?? "1970";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  return `${y}-${m}`;
}

/** Suma (o resta) meses a "yyyy-MM". */
export function shiftPeriod(period: string, delta: number): string {
  const [y, m] = period.split("-").map(Number);
  const idx = y * 12 + (m - 1) + delta;
  const ny = Math.floor(idx / 12);
  const nm = (idx % 12) + 1;
  return `${ny}-${String(nm).padStart(2, "0")}`;
}

/** "2026-12" → "diciembre 2026" (o "Diciembre 2026" con capitalize). */
export function periodLabel(period: string, capitalize = false): string {
  const [y, m] = period.split("-").map(Number);
  const name = MONTHS[(m || 1) - 1] ?? "";
  const s = `${name} ${y}`;
  return capitalize ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

/** Nombre del mes de un periodo ("noviembre"). */
export function periodMonth(period: string): string {
  const m = Number(period.split("-")[1]);
  return MONTHS[(m || 1) - 1] ?? "";
}

/** Variación % de lo recaudado vs. el mes anterior (entero). null si el mes anterior fue 0. */
export function collectedDelta(s: Pick<BillingSummary, "collected" | "collectedPrevious">): number | null {
  const prev = toNumber(s.collectedPrevious);
  if (prev <= 0) return null;
  return Math.round(((toNumber(s.collected) - prev) / prev) * 100);
}

export function isDelinquencyHigh(rate: number | null | undefined): boolean {
  return typeof rate === "number" && rate > DELINQUENCY_THRESHOLD;
}

/** "18.4 %" con 1 decimal (formato es-MX con punto decimal). */
export function formatPercent(rate: number | null | undefined): string {
  const v = typeof rate === "number" && Number.isFinite(rate) ? rate : 0;
  return `${v.toFixed(1)} %`;
}

export type BoardLite = { id: string; orgId?: string; name: string; supervisorName?: string | null };
export type BoardRowVm = {
  id: string; orgId?: string; name: string; supervisor: string | null;
  units: number; collectionRate: number; delinquentUnits: number; pendingPayments: number;
  /** Con adeudo por arriba del 15 % de las unidades. */
  delinquentHigh: boolean;
};

/** Une la lista de condominios (board-api) con `byBoard` del resumen por `boardId`. Orden: nombre. */
export function joinBoards(boards: BoardLite[], byBoard: BoardSummaryDto[] | null | undefined): BoardRowVm[] {
  const map = new Map<string, BoardSummaryDto>();
  for (const b of byBoard ?? []) map.set(String(b.boardId), b);
  return boards
    .map((b) => {
      const s = map.get(String(b.id));
      const units = s?.units ?? 0;
      const delinquentUnits = s?.delinquentUnits ?? 0;
      return {
        id: b.id, orgId: b.orgId, name: b.name, supervisor: b.supervisorName ?? null,
        units, collectionRate: s?.collectionRate ?? 0, delinquentUnits, pendingPayments: s?.pendingPayments ?? 0,
        delinquentHigh: units > 0 && (delinquentUnits / units) * 100 > DELINQUENCY_THRESHOLD,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}

/** Condominio al que lleva "Pagos por conciliar": el que tiene más pagos por revisar (null si ninguno). */
export function boardToReconcile(rows: BoardRowVm[]): BoardRowVm | null {
  const withPending = rows.filter((r) => r.pendingPayments > 0);
  if (withPending.length === 0) return null;
  return withPending.reduce((a, b) => (b.pendingPayments > a.pendingPayments ? b : a));
}

/** S6-02 (ARQ-40): "Motivo: …" solo para pagos rechazados con motivo (texto plano; null si no aplica). */
export function rejectionText(p: Pick<PaymentDto, "reconciliationStatus" | "rejectionReason">): string | null {
  const r = p.reconciliationStatus === "REJECTED" ? (p.rejectionReason ?? "").trim() : "";
  return r ? `Motivo: ${r}` : null;
}

/* ---------------- UI-CONDOMINO CO-4: cobranza del condominio para el condómino ---------------- */

/** Respuesta de GET /billing/stats/collection-by-board/mine. */
export type BoardCollection = { boardId?: string; billed?: number | string | null; collected?: number | string | null; percentage?: number | null };

/** Últimos `n` meses ("yyyy-MM"), el mes en curso en CDMX primero. */
export function lastPeriods(now: Date = new Date(), n = 12): string[] {
  const cur = currentPeriod(now);
  return Array.from({ length: n }, (_, i) => shiftPeriod(cur, -i));
}

/** % de cobranza: el del servidor o, si no viene, cobrado / facturado (0 si no hay nada facturado). */
export function collectionPercent(c: BoardCollection): number {
  if (typeof c.percentage === "number" && Number.isFinite(c.percentage)) return c.percentage;
  const billed = toNumber(c.billed);
  return billed > 0 ? (toNumber(c.collected) / billed) * 100 : 0;
}
