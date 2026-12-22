// lib/reports.ts — S9-05: lógica pura de la pantalla Reportes (periodo → fechas, uniones con los condominios,
// "Necesitan atención", semanas del mes y CSV). Sin React, para probarla con Jest.
// Nunca se cae al id: una fila cuyo condominio no está en la lista se descarta.
import { cdmxDay, expenseCategoryLabel, toNumber } from "../theme/format";
import { currentPeriod, formatPercent, periodLabel, shiftPeriod } from "./billingStats";
import { csvMoney, toCsv } from "./csv";

export type ReportsTab = "collection" | "expenses" | "work";
export const TABS: ReportsTab[] = ["collection", "expenses", "work"];

/** Umbrales fijos de "Necesitan atención" (§3.2). */
export const ATTENTION_COLLECTION_PCT = 70;
export const ATTENTION_OVERDUE = 3;
export const ATTENTION_MAX = 5;

const pad = (n: number) => String(n).padStart(2, "0");
const SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/* ---------------- Periodos ---------------- */

/** Los `n` meses hasta el actual (CDMX), el actual primero: [{ value: "2026-12", label: "Diciembre 2026" }, …]. */
export function periodOptions(now: Date = new Date(), n = 12): { value: string; label: string }[] {
  const cur = currentPeriod(now);
  return Array.from({ length: n }, (_, i) => {
    const p = shiftPeriod(cur, -i);
    return { value: p, label: periodLabel(p, true) };
  });
}

/** ¿"yyyy-MM" válido y dentro de las opciones? */
export function isValidPeriod(p: string | undefined | null, now: Date = new Date()): p is string {
  return !!p && periodOptions(now).some((o) => o.value === p);
}

const lastDayOf = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/**
 * Fechas del periodo para board-api: `from` = día 1; `to` = hoy si es el mes en curso, si no el último día.
 * `monthEnd` = último día del mes (para el Reporte de trabajo del comité, que acepta el mes completo).
 */
export function periodRange(period: string, now: Date = new Date()): { from: string; to: string; monthEnd: string } {
  const [y, m] = period.split("-").map(Number);
  const from = `${y}-${pad(m)}-01`;
  const monthEnd = `${y}-${pad(m)}-${pad(lastDayOf(y, m))}`;
  const t = cdmxDay(now);
  const today = `${t.year}-${pad(t.month + 1)}-${pad(t.day)}`;
  return { from, to: today < monthEnd && today >= from ? today : monthEnd, monthEnd };
}

/** Los 6 periodos que terminan en `period` (el más antiguo primero). */
export function trendPeriods(period: string, n = 6): string[] {
  return Array.from({ length: n }, (_, i) => shiftPeriod(period, i - (n - 1)));
}

/** "dic" de "2026-12". */
export function periodShort(period: string): string {
  return SHORT[(Number(period.split("-")[1]) || 1) - 1];
}

/* ---------------- Tonos de cobranza (§3.6) ---------------- */

export type Tone = "success" | "warning" | "error" | "neutral";
export function collectionTone(pct: number): { tone: Tone; icon: string; label: string } {
  if (pct >= 90) return { tone: "success", icon: "checkmark-circle", label: "Bien" };
  if (pct >= 70) return { tone: "warning", icon: "alert-outline", label: "Regular" };
  return { tone: "error", icon: "alert-circle-outline", label: "Baja" };
}

/** % con 1 decimal; 0 si no hay facturado. */
export function rate(collected: number, billed: number): number {
  return billed > 0 ? Math.round((collected / billed) * 1000) / 10 : 0;
}

/* ---------------- Datos crudos de la API ---------------- */

export type BoardLite = { id: string; orgId?: string; name: string };
export type CollectionDto = { boardId: string; billed: unknown; collected: unknown };
export type ExpenseDto = { boardId: string; totalExpenses: unknown };
export type CategoryDto = { category?: string | null; total: unknown };
export type WorkBoardDto = { boardId: string; boardName?: string; open: number; inProgress: number; overdue: number; doneInPeriod: number };
export type WorkDto = {
  open?: number; inProgress?: number; overdue?: number; doneInPeriod?: number; avgCloseDays?: number | null;
  perDayDone?: { date: string; done: number }[]; byBoard?: WorkBoardDto[];
};

/** Lista de /board/boards → condominios activos ordenados por nombre (sin nombre → "Condominio sin nombre"). */
export function toBoards(raw: unknown): BoardLite[] {
  const list: any[] = Array.isArray(raw) ? raw : ((raw as any)?.content ?? []);
  return list
    .filter((b) => b && b.id && (b.status == null || b.status === "ACTIVE"))
    .map((b) => ({ id: String(b.id), orgId: b.orgId, name: String(b.name ?? "").trim() || "Condominio sin nombre" }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}

/* ---------------- Cobranza ---------------- */

export type CollectionRow = { boardId: string; name: string; billed: number; collected: number; pending: number; pct: number };

/** Une condominios y cobranza: todos los condominios (sin cuotas → 0), ordenados de peor a mejor %; sin cuotas al final. */
export function collectionRows(boards: BoardLite[], data: CollectionDto[] | null | undefined): CollectionRow[] {
  const map = new Map<string, CollectionDto>();
  for (const r of data ?? []) map.set(String(r.boardId), r);
  return boards
    .map((b) => {
      const r = map.get(b.id);
      const billed = toNumber(r?.billed);
      const collected = toNumber(r?.collected);
      return { boardId: b.id, name: b.name, billed, collected, pending: Math.max(0, billed - collected), pct: rate(collected, billed) };
    })
    .sort((a, b) => (a.billed > 0 ? 0 : 1) - (b.billed > 0 ? 0 : 1) || a.pct - b.pct || a.name.localeCompare(b.name, "es"));
}

export function collectionTotals(rows: CollectionRow[]) {
  const billed = rows.reduce((s, r) => s + r.billed, 0);
  const collected = rows.reduce((s, r) => s + r.collected, 0);
  return { billed, collected, pending: Math.max(0, billed - collected), pct: rate(collected, billed), withBalance: rows.filter((r) => r.billed - r.collected > 0).length };
}

/* ---------------- Gastos ---------------- */

export type ExpenseRow = { boardId: string; name: string; expenses: number; collected: number; balance: number; share: number };

/** Condominios con egresos o cobrado en el periodo, de mayor a menor egreso. `share` = % del total de egresos. */
export function expenseRows(boards: BoardLite[], expenses: ExpenseDto[] | null | undefined, collection: CollectionDto[] | null | undefined): ExpenseRow[] {
  const exp = new Map<string, number>();
  for (const r of expenses ?? []) exp.set(String(r.boardId), (exp.get(String(r.boardId)) ?? 0) + toNumber(r.totalExpenses));
  const col = new Map<string, number>();
  for (const r of collection ?? []) col.set(String(r.boardId), toNumber(r.collected));
  const total = boards.reduce((s, b) => s + (exp.get(b.id) ?? 0), 0);
  return boards
    .map((b) => {
      const e = exp.get(b.id) ?? 0;
      const c = col.get(b.id) ?? 0;
      return { boardId: b.id, name: b.name, expenses: e, collected: c, balance: c - e, share: total > 0 ? Math.round((e / total) * 1000) / 10 : 0 };
    })
    .filter((r) => r.expenses > 0)
    .sort((a, b) => b.expenses - a.expenses || a.name.localeCompare(b.name, "es"));
}

export type CategoryRow = { key: string; label: string; total: number; share: number };

/** Categorías traducidas (las repetidas o desconocidas se suman en "Otros"), de mayor a menor. */
export function categoryRows(data: CategoryDto[] | null | undefined): CategoryRow[] {
  const acc = new Map<string, number>();
  for (const r of data ?? []) {
    const label = expenseCategoryLabel(r.category);
    acc.set(label, (acc.get(label) ?? 0) + toNumber(r.total));
  }
  const total = [...acc.values()].reduce((s, v) => s + v, 0);
  return [...acc.entries()]
    .filter(([, v]) => v > 0)
    .map(([label, v]) => ({ key: label, label, total: v, share: total > 0 ? Math.round((v / total) * 1000) / 10 : 0 }))
    .sort((a, b) => b.total - a.total);
}

/* ---------------- Trabajo ---------------- */

export type WorkRow = { boardId: string; name: string; open: number; inProgress: number; overdue: number; done: number };

/** Une condominios con `byBoard`; orden: vencidas desc, luego abiertas desc. */
export function workRows(boards: BoardLite[], data: WorkDto | null | undefined): WorkRow[] {
  const map = new Map<string, WorkBoardDto>();
  for (const r of data?.byBoard ?? []) map.set(String(r.boardId), r);
  return boards
    .map((b) => {
      const r = map.get(b.id);
      return { boardId: b.id, name: b.name, open: r?.open ?? 0, inProgress: r?.inProgress ?? 0, overdue: r?.overdue ?? 0, done: r?.doneInPeriod ?? 0 };
    })
    .sort((a, b) => b.overdue - a.overdue || b.open - a.open || a.name.localeCompare(b.name, "es"));
}

export function workTotals(rows: WorkRow[]) {
  return rows.reduce((t, r) => ({ open: t.open + r.open, inProgress: t.inProgress + r.inProgress, overdue: t.overdue + r.overdue, done: t.done + r.done }),
    { open: 0, inProgress: 0, overdue: 0, done: 0 });
}

/** Semanas lunes–domingo del mes (CDMX), recortadas al mes: "1–6 dic" … "28–31 dic", con las terminadas de cada una. */
export function weeksOfMonth(period: string, perDay: { date: string; done: number }[] | null | undefined): { key: string; label: string; value: number }[] {
  const [y, m] = period.split("-").map(Number);
  const last = lastDayOf(y, m);
  const byDay = new Map<string, number>();
  for (const d of perDay ?? []) byDay.set(d.date, (byDay.get(d.date) ?? 0) + (d.done ?? 0));
  const out: { key: string; label: string; value: number }[] = [];
  let start = 1;
  while (start <= last) {
    const dow = new Date(Date.UTC(y, m - 1, start)).getUTCDay(); // 0 = domingo
    const end = Math.min(last, start + (dow === 0 ? 0 : 7 - dow));
    let value = 0;
    for (let d = start; d <= end; d++) value += byDay.get(`${y}-${pad(m)}-${pad(d)}`) ?? 0;
    out.push({ key: `${start}`, label: start === end ? `${start} ${SHORT[m - 1]}` : `${start}–${end} ${SHORT[m - 1]}`, value });
    start = end + 1;
  }
  return out;
}

/* ---------------- Necesitan atención (§3.2) ---------------- */

export type AttentionReason = { tab: ReportsTab; text: string };
export type AttentionItem = { boardId: string; name: string; reasons: AttentionReason[] };

/**
 * Reglas: cobranza < 70 % con facturado > 0; ≥ 3 vencidas (solo si ya cargó Trabajo); egresos > cobrado con egresos > 0.
 * Una fuente que no cargó (null) no se evalúa. Primero los de más motivos; máximo 5.
 */
export function attention(boards: BoardLite[], src: {
  collection?: CollectionDto[] | null; expenses?: ExpenseDto[] | null; work?: WorkDto | null;
}): AttentionItem[] {
  const col = src.collection ? new Map(collectionRows(boards, src.collection).map((r) => [r.boardId, r])) : null;
  const exp = src.expenses ? new Map((src.expenses ?? []).map((r) => [String(r.boardId), toNumber(r.totalExpenses)])) : null;
  const work = src.work?.byBoard ? new Map(src.work.byBoard.map((r) => [String(r.boardId), r])) : null;
  const items: AttentionItem[] = [];
  for (const b of boards) {
    const reasons: AttentionReason[] = [];
    const c = col?.get(b.id);
    if (c && c.billed > 0 && c.pct < ATTENTION_COLLECTION_PCT) reasons.push({ tab: "collection", text: `Cobranza de ${formatPercent(c.pct)}` });
    const w = work?.get(b.id);
    if (w && w.overdue >= ATTENTION_OVERDUE) reasons.push({ tab: "work", text: `${w.overdue} tareas vencidas` });
    const e = exp?.get(b.id) ?? 0;
    // "cobrado" requiere la cobranza cargada; sin ella la regla no se evalúa.
    if (exp && col && e > 0 && e > (c?.collected ?? 0)) reasons.push({ tab: "expenses", text: "Gastó más de lo que cobró" });
    if (reasons.length) items.push({ boardId: b.id, name: b.name, reasons });
  }
  return items.sort((a, b) => b.reasons.length - a.reasons.length || a.name.localeCompare(b.name, "es")).slice(0, ATTENTION_MAX);
}

/* ---------------- CSV (§3.7) ---------------- */

export function collectionCsv(rows: CollectionRow[]): string {
  return toCsv(["Condominio", "Facturado", "Cobrado", "Pendiente", "Cobranza (%)"],
    rows.map((r) => [r.name, csvMoney(r.billed), csvMoney(r.collected), csvMoney(r.pending), r.billed > 0 ? r.pct.toFixed(1) : ""]));
}

export function expensesCsv(rows: ExpenseRow[]): string {
  return toCsv(["Condominio", "Egresos", "Cobrado", "Cobrado menos egresos", "% del total de egresos"],
    rows.map((r) => [r.name, csvMoney(r.expenses), csvMoney(r.collected), csvMoney(r.balance), r.share.toFixed(1)]));
}

/** "cobranza-2026-12.csv" o "cobranza-2026-12-Arboledas.csv" (el nombre se limpia con safeFileName al guardar). */
export function csvFileName(kind: "cobranza" | "gastos" | "trabajo", period: string, boardName?: string | null): string {
  return `${kind}-${period}${boardName ? `-${boardName}` : ""}.csv`;
}
