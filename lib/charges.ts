// lib/charges.ts — UI-PERSONAL (ui-op-cond.md OP-3): cargos por cubrir de una unidad en ventanilla.
// Corrección: antes se pedía status=PENDING y los cargos OVERDUE y PARTIALLY_PAID no aparecían; además el monto
// sugerido sumaba `amount` y cobraba de más en los parciales. Ahora se pide cada estado abierto por separado (OC-REV-01) y se filtra aquí.
import { toNumber } from "@/theme";

export type ChargeLite = { id: string; concept?: string | null; amount?: unknown; paidAmount?: unknown; dueDate?: string | null; status?: string | null };

export const OPEN_CHARGE_STATUSES = ["PENDING", "PARTIALLY_PAID", "OVERDUE"];

const cents = (n: number) => Math.round(n * 100);

/** Saldo por cubrir de un cargo (amount − paidAmount, nunca negativo), en pesos con 2 decimales. */
export function chargeBalance(c: ChargeLite): number {
  return Math.max(0, cents(toNumber(c.amount)) - cents(toNumber(c.paidAmount))) / 100;
}

/** Cargos con saldo: primero los vencidos y luego por fecha de vencimiento (los sin fecha al final). */
export function openCharges<T extends ChargeLite>(list: T[]): T[] {
  const due = (c: ChargeLite) => (c.dueDate ? Date.parse(c.dueDate) : Number.MAX_SAFE_INTEGER);
  return list
    .filter((c) => OPEN_CHARGE_STATUSES.includes(String(c.status)) && chargeBalance(c) > 0)
    .sort((a, b) => Number(b.status === "OVERDUE") - Number(a.status === "OVERDUE") || due(a) - due(b));
}

/** Suma de los saldos de los cargos elegidos (en centavos para no acumular errores de punto flotante). */
export function sumBalances(list: ChargeLite[], ids: string[]): number {
  return list.filter((c) => ids.includes(c.id)).reduce((s, c) => s + cents(chargeBalance(c)), 0) / 100;
}

/** "1,000.50" / "1000,5" / "$1,000" → número; vacío o inválido → NaN. */
export function parseMoneyInput(s: string): number {
  const t = s.replace(/[$\s]/g, "").replace(/,(?=\d{3}(\D|$))/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return NaN;
  return Number(t);
}

/** Orden natural de identificadores ("Casa 2" antes que "Casa 10"). */
export const naturalCompare = (a: string, b: string) => a.localeCompare(b, "es", { numeric: true, sensitivity: "base" });
