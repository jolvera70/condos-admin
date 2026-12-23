// lib/expenses.ts — UI-PERSONAL V-3 (ui-op-cond.md): periodo, totales y validación de Egresos. "Hoy" y "este mes" son
// de CDMX (antes `todayISO()` en UTC proponía mañana después de las 18:00 y el mes siguiente el día 31 por la noche).
import { expenseCategoryLabel, toNumber } from "@/theme";
import { currentPeriod, periodLabel, shiftPeriod } from "./billingStats";
import { parseMoneyInput } from "./charges";

export const EXPENSE_CATEGORIES = ["SERVICES", "SUPPLIERS", "PAYROLL", "MAINTENANCE", "INSURANCE", "OTHER"];
/** PaymentMethod del servidor (billing-api): no existe "Cheque". */
export const EXPENSE_METHODS = [
  { value: "TRANSFER", label: "Transferencia" }, { value: "CASH", label: "Efectivo" },
  { value: "CARD", label: "Tarjeta" }, { value: "OTHER", label: "Otro" },
];

export type ExpenseLite = { id: string; concept?: string | null; providerName?: string | null; category?: string | null; amount?: unknown; status?: string | null; expenseDate?: string | null };

/** Últimos `n` meses ("diciembre 2026"…), el primero es el mes en curso de CDMX. */
export function periodOptions(now: Date = new Date(), n = 12): { value: string; label: string }[] {
  const cur = currentPeriod(now);
  return Array.from({ length: n }, (_, i) => { const p = shiftPeriod(cur, -i); return { value: p, label: periodLabel(p) }; });
}

export function expenseKpis(list: ExpenseLite[]): { total: number; count: number; topCategory: string | null; topAmount: number } {
  const active = list.filter((e) => e.status !== "CANCELLED");
  const byCat = new Map<string, number>();
  let total = 0;
  for (const e of active) {
    const c = Math.round(toNumber(e.amount) * 100);
    total += c;
    const k = String(e.category ?? "OTHER");
    byCat.set(k, (byCat.get(k) ?? 0) + c);
  }
  let top: [string, number] | null = null;
  for (const kv of byCat) if (!top || kv[1] > top[1]) top = kv;
  return { total: total / 100, count: active.length, topCategory: top ? expenseCategoryLabel(top[0]) : null, topAmount: top ? top[1] / 100 : 0 };
}

export function matchesExpense(e: ExpenseLite, normalizedQuery: string, normalize: (s?: string | null) => string): boolean {
  if (!normalizedQuery) return true;
  return normalize(`${e.concept ?? ""} ${e.providerName ?? ""}`).includes(normalizedQuery);
}

export type ExpenseForm = { concept: string; category: string; provider: string; amount: string; date: string; method: string; notes: string };

export function expenseProblems(f: ExpenseForm, today: string): Partial<Record<keyof ExpenseForm, string>> {
  const p: Partial<Record<keyof ExpenseForm, string>> = {};
  const c = f.concept.trim();
  if (c.length < 3) p.concept = "Escribe el concepto (al menos 3 caracteres).";
  else if (c.length > 120) p.concept = "Usa 120 caracteres o menos.";
  if (!f.category) p.category = "Elige una categoría.";
  if (!(parseMoneyInput(f.amount) > 0)) p.amount = "Escribe un monto mayor que 0.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date)) p.date = "Elige la fecha del pago.";
  else if (f.date > today) p.date = "La fecha no puede ser posterior a hoy.";
  if (f.notes.length > 500) p.notes = "Usa 500 caracteres o menos.";
  return p;
}
