// lib/financeReport.ts — S11-06 (CF-016, sprint-11-diseno-reporte-financiero.md): contrato del reporte financiero
// mensual (BE-11.6-2) y textos puros (conceptos, rangos, frase, captions, nombre de archivo, saldo inicial). Sin React:
// lo prueba lib/__tests__/financeReport.test.ts. Los textos son los mismos del PDF (board-api FinanceLabels).
import { expenseCategoryLabel, formatMoney, toNumber } from "../theme/format";
import { periodLabel, shiftPeriod } from "./billingStats";
import { collectionTone } from "./reports";

const MONTHS_LONG = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const MONTHS_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

type Money = number | string;
export type FinanceAudience = "admin" | "residents";
export type FinanceReportDto = {
  board: { id: string; name: string };
  period: string;
  cutoffDate: string;
  inProgress: boolean;
  audience: FinanceAudience;
  generatedAt: string;
  generatedByName: string;
  unitsActive: number;
  income: {
    total: Money; payments: number;
    byConcept: Array<{ key: string; concept?: string | null; amount: Money }>;
    pendingReconciliation?: { count: number; amount: Money } | null;
  };
  expenses: {
    total: Money; count: number; withReceipt: number;
    byCategory: Array<{ category: string; amount: Money; count: number }>;
    items: Array<{ id: string; expenseDate?: string | null; concept?: string | null; category?: string | null; providerName?: string | null;
      amount: Money; hasReceipt: boolean; receiptFileId?: string | null; receiptFileName?: string | null }>;
  };
  monthCharges: { regular: ChargeTotals; extraordinary: ChargeTotals };
  delinquency: {
    amount: Money; units: number; aging: Array<{ key: string; charges: number; amount: Money }>;
    byUnit?: Array<{ unitId: string; identifier: string; ownerName?: string | null; charges: number; amount: Money; oldestDueDate?: string | null }> | null;
  };
  balance: {
    mode: "OPENING" | "BEFORE_OPENING" | "NONE";
    opening?: { amount: Money; asOf: string; setAt?: string | null; setByName?: string | null } | null;
    monthOpening?: Money | null; monthClosing?: Money | null;
    cumulative?: { since?: string | null; income: Money; expenses: Money; net: Money } | null;
  };
  canEditOpeningBalance?: boolean | null;
};
export type ChargeTotals = { count: number; billed: Money; collected: Money };

const ymd = (s: string) => s.split("-").map(Number);

/** "30 de noviembre de 2026" (fecha de negocio "AAAA-MM-DD", sin zona). */
export function longDate(s: string): string {
  const [y, m, d] = ymd(s);
  return `${d} de ${MONTHS_LONG[(m || 1) - 1]} de ${y}`;
}

/** "sep 2026" de "2026-09". */
export function shortMonth(period: string): string {
  const [y, m] = ymd(period);
  return `${MONTHS_SHORT[(m || 1) - 1]} ${y}`;
}

/** Etiqueta del concepto de ingreso (§4.2). */
export function conceptLabel(key: string, concept: string | null | undefined, period: string): string {
  switch (key) {
    case "CURRENT_FEES": return `Cuotas de mantenimiento de ${periodLabel(period)}`;
    case "ARREARS": return "Adeudos de meses anteriores";
    case "ADVANCE": return "Cuotas adelantadas";
    case "EXTRAORDINARY": return `Cuota extraordinaria: ${concept?.trim() || "sin concepto"}`;
    case "EXTRAORDINARY_OTHER": return "Otras cuotas extraordinarias";
    case "CREDIT": return "Saldo a favor de unidades";
    default: return "Otros ingresos";
  }
}

const AGING: Record<string, string> = { D1_30: "1 a 30 días", D31_60: "31 a 60 días", D61_90: "61 a 90 días", D90_PLUS: "Más de 90 días" };
export const agingLabel = (key: string) => AGING[key] ?? "Sin fecha";

/** "80.0 %" con 1 decimal; "—" sin base. */
export function percent1(part: Money, whole: Money): string {
  const w = toNumber(whole);
  if (!w) return "—";
  return `${((toNumber(part) / w) * 100).toFixed(1)} %`;
}

/** Saldo del mes: Superávit (≥ 0) / Déficit / Sin movimientos; nunca solo color. */
export function netState(income: Money, expenses: Money): { label: string; tone: "success" | "error" | "neutral"; icon: "trending-up-outline" | "trending-down-outline" | "remove-outline" } {
  const i = toNumber(income), e = toNumber(expenses);
  if (i === 0 && e === 0) return { label: "Sin movimientos", tone: "neutral", icon: "remove-outline" };
  return i - e < 0 ? { label: "Déficit", tone: "error", icon: "trending-down-outline" } : { label: "Superávit", tone: "success", icon: "trending-up-outline" };
}

/** "En diciembre 2026 entraron $30,000.00 y se pagaron $25,000.00: quedaron $5,000.00." */
export function financeSentence(period: string, income: Money, expenses: Money): string {
  const i = toNumber(income), e = toNumber(expenses), m = periodLabel(period);
  if (i === 0 && e === 0) return `En ${m} no hubo ingresos ni egresos.`;
  const net = i - e;
  return `En ${m} entraron ${formatMoney(i)} y se pagaron ${formatMoney(e)}: ${net < 0 ? `faltaron ${formatMoney(-net)}` : `quedaron ${formatMoney(net)}`}.`;
}

/** "Además hay 1 pago por conciliar por $1,500.00; se contará cuando se concilie." (singular y plural). */
export function pendingReconciliationText(count: number, amount: Money): string {
  return count === 1
    ? `Además hay 1 pago por conciliar por ${formatMoney(amount)}; se contará cuando se concilie.`
    : `Además hay ${count} pagos por conciliar por ${formatMoney(amount)}; se contarán cuando se concilien.`;
}

/** "4 de 20 (20 %)". */
export function delinquentUnitsText(units: number, active: number): string {
  return active > 0 ? `${units} de ${active} (${Math.round((units * 100) / active)} %)` : `${units}`;
}

export const paymentsCaption = (n: number) => (n === 1 ? "1 pago conciliado" : `${n} pagos conciliados`);
export const expensesCaption = (n: number, withReceipt: number) => `${n === 1 ? "1 egreso" : `${n} egresos`} · ${withReceipt} con comprobante`;

/** Badge de cobranza (§3.6) o null si no hay base. */
export function collectionBadge(collected: Money, billed: Money) {
  const b = toNumber(billed);
  if (!b) return null;
  return collectionTone((toNumber(collected) / b) * 100);
}

/** KPI 4 según el saldo inicial (decisión de Jorge 2026-12-23). */
export function balanceKpi(b: FinanceReportDto["balance"]): { label: string; value: string; caption: string } {
  if (b.mode === "OPENING") {
    return { label: "Saldo final del mes", value: formatMoney(b.monthClosing ?? 0), caption: `Saldo inicial del mes: ${formatMoney(b.monthOpening ?? 0)}` };
  }
  if (b.mode === "BEFORE_OPENING" && b.opening) {
    return { label: "Saldo final del mes", value: "—", caption: `Sin datos antes del ${longDate(b.opening.asOf)}` };
  }
  const since = b.cumulative?.since;
  if (!since) return { label: "Acumulado", value: "—", caption: "Aún no hay movimientos registrados." };
  return { label: `Acumulado desde ${shortMonth(since)}`, value: formatMoney(b.cumulative?.net ?? 0), caption: "Sin saldo inicial: solo lo registrado en Condomina." };
}

/** Mes sin ingresos, egresos, cuotas ni adeudos → EmptyState (el PDF sigue disponible). */
export function isEmptyReport(r: FinanceReportDto): boolean {
  return toNumber(r.income.total) === 0 && r.expenses.count === 0 && r.monthCharges.regular.count + r.monthCharges.extraordinary.count === 0
    && r.delinquency.units === 0 && toNumber(r.delinquency.amount) === 0;
}

/** Mismo nombre que el servidor (el Content-Disposition no se expone por CORS). */
export function financeFileName(boardName: string, period: string, residents: boolean): string {
  const slug = (boardName || "condominio").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 60).replace(/-$/, "") || "condominio";
  return `reporte-financiero-${residents ? "residentes-" : ""}${slug}-${period}.pdf`;
}

/** Fechas posibles del saldo inicial: día 1 de los últimos `n` meses (el actual primero). */
export function openingDateOptions(currentPeriod: string, n = 24): { value: string; label: string }[] {
  return Array.from({ length: n }, (_, i) => {
    const p = shiftPeriod(currentPeriod, -i);
    return { value: `${p}-01`, label: longDate(`${p}-01`) };
  });
}

/** Monto del saldo inicial: admite negativo ("-1,200.50"), 0 y hasta 2 decimales. NaN si no es válido. */
export function parseSignedMoney(s: string): number {
  const t = s.replace(/[$\s]/g, "").replace(/−/g, "-");
  const neg = t.startsWith("-");
  const body = (neg ? t.slice(1) : t).replace(/,(?=\d{3}(\D|$))/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(body)) return NaN;
  const v = Number(body);
  return neg ? -v : v;
}

export function openingProblem(amount: string, asOf: string): string | null {
  if (!amount.trim()) return "Escribe el monto del saldo inicial.";
  const v = parseSignedMoney(amount);
  if (Number.isNaN(v)) return "Escribe un monto válido, con hasta 2 decimales (puede ser 0 o negativo).";
  if (Math.abs(v) > 999_999_999.99) return "El monto es demasiado grande.";
  if (!/^\d{4}-\d{2}-01$/.test(asOf)) return "Elige la fecha del saldo inicial.";
  return null;
}

export { expenseCategoryLabel };
