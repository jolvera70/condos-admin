// e2e/fixtures/finance.ts — S11-06 (sprint-11-diseno-reporte-financiero.md §9): reporte financiero de "Torres del Sol"
// con la forma real de board-api (BE-11.6-2). Diciembre 2026 en curso: 30,000 cobrados (24,000 de cuotas del mes,
// 4,500 de adeudos y 1,500 a favor), 25,000 de egresos (uno sin comprobante), 4 unidades con adeudo. Las claves internas
// (CURRENT_FEES, D1_30, PAYROLL…) vienen en los datos: ninguna debe verse en la UI.
import * as d from "./data";

const RECEIPT = (n: string) => `orgs/${d.ORG}/boards/${d.BOARD}/expense-receipt/${n}.pdf`;
export const UNIT_TOP = "000000000000000000000d20";

export function financeReport(over: Record<string, unknown> = {}) {
  return {
    board: { id: d.BOARD, name: "Torres del Sol" }, period: "2026-12", cutoffDate: "2026-12-18", inProgress: true, audience: "admin",
    generatedAt: "2026-12-18T16:42:00Z", generatedByName: "Ana Ruiz", unitsActive: 20,
    income: {
      total: 30000.0, payments: 20,
      byConcept: [{ key: "CURRENT_FEES", amount: 24000.0 }, { key: "ARREARS", amount: 4500.0 }, { key: "CREDIT", amount: 1500.0 }],
      pendingReconciliation: { count: 1, amount: 1500.0 },
    },
    expenses: {
      total: 25000.0, count: 4, withReceipt: 3,
      byCategory: [{ category: "PAYROLL", amount: 12000.0, count: 1 }, { category: "SERVICES", amount: 9800.0, count: 2 },
        { category: "MAINTENANCE", amount: 3200.0, count: 1 }],
      items: [
        { id: "e1", expenseDate: "2026-12-02", concept: "Impermeabilización de la azotea", category: "MAINTENANCE", providerName: "Impermeabilizantes del Norte", amount: 3200.0, hasReceipt: false },
        { id: "e2", expenseDate: "2026-12-05", concept: "Recibo de luz de áreas comunes", category: "SERVICES", providerName: "CFE", amount: 5000.0, hasReceipt: true, receiptFileId: RECEIPT("e2"), receiptFileName: "recibo-luz.pdf" },
        { id: "e3", expenseDate: "2026-12-06", concept: "Recibo de agua", category: "SERVICES", providerName: "Agua municipal", amount: 4800.0, hasReceipt: true, receiptFileId: RECEIPT("e3"), receiptFileName: "recibo-agua.pdf" },
        { id: "e4", expenseDate: "2026-12-15", concept: "Nómina de vigilancia", category: "PAYROLL", providerName: "Juan Pérez", amount: 12000.0, hasReceipt: true, receiptFileId: RECEIPT("e4"), receiptFileName: "nomina.pdf" },
      ],
    },
    monthCharges: { regular: { count: 20, billed: 30000.0, collected: 24000.0 }, extraordinary: { count: 0, billed: 0, collected: 0 } },
    delinquency: {
      amount: 7500.0, units: 4,
      aging: [{ key: "D1_30", charges: 4, amount: 6000.0 }, { key: "D31_60", charges: 1, amount: 1500.0 }, { key: "D61_90", charges: 0, amount: 0 },
        { key: "D90_PLUS", charges: 0, amount: 0 }],
      byUnit: [
        { unitId: UNIT_TOP, identifier: "Casa 20", ownerName: "Ana López", charges: 2, amount: 3000.0, oldestDueDate: "2026-11-10" },
        { unitId: "000000000000000000000d17", identifier: "Casa 17", ownerName: null, charges: 1, amount: 1500.0, oldestDueDate: "2026-12-10" },
        { unitId: "000000000000000000000d18", identifier: "Casa 18", ownerName: "Luis Gómez", charges: 1, amount: 1500.0, oldestDueDate: "2026-12-10" },
        { unitId: "000000000000000000000d19", identifier: "Casa 19", ownerName: "Rosa Díaz", charges: 1, amount: 1500.0, oldestDueDate: "2026-12-10" },
      ],
    },
    balance: { mode: "NONE", cumulative: { since: "2026-09", income: 54000.0, expenses: 26000.0, net: 28000.0 } },
    canEditOpeningBalance: true,
    ...over,
  };
}

/** Versión para residentes tal como la manda el servidor (sin detalle por unidad, proveedor ni archivos). */
export function residentsReport(over: Record<string, unknown> = {}) {
  const r = financeReport() as any;
  return {
    ...r, audience: "residents", canEditOpeningBalance: undefined, generatedByName: "Marta Ruiz",
    expenses: { ...r.expenses, items: r.expenses.items.map(({ providerName, receiptFileId, receiptFileName, ...e }: any) => e) },
    delinquency: { ...r.delinquency, byUnit: undefined },
    ...over,
  };
}

export const emptyReport = (over: Record<string, unknown> = {}) => financeReport({
  period: "2026-10", cutoffDate: "2026-10-31", inProgress: false,
  income: { total: 0, payments: 0, byConcept: [], pendingReconciliation: { count: 0, amount: 0 } },
  expenses: { total: 0, count: 0, withReceipt: 0, byCategory: [], items: [] },
  monthCharges: { regular: { count: 0, billed: 0, collected: 0 }, extraordinary: { count: 0, billed: 0, collected: 0 } },
  delinquency: { amount: 0, units: 0, aging: [{ key: "D1_30", charges: 0, amount: 0 }, { key: "D31_60", charges: 0, amount: 0 }, { key: "D61_90", charges: 0, amount: 0 }, { key: "D90_PLUS", charges: 0, amount: 0 }], byUnit: [] },
  ...over,
});

/** Texto visible sin claves internas ni "fondo" (criterio 9). */
export const FIN_INTERNALS = /\b(PENDING|RECONCILED|REGULAR|EXTRAORDINARY|SERVICES|PAYROLL|MAINTENANCE|CURRENT_FEES|ARREARS|CREDIT|D1_30|D31_60|D90_PLUS|OPENING|BEFORE_OPENING|NONE)\b/;
