/** S11-06: textos puros del reporte financiero (mismos que el PDF). Corre en 3 zonas horarias. */
import {
  agingLabel, balanceKpi, conceptLabel, delinquentUnitsText, expensesCaption, financeFileName, financeSentence, isEmptyReport,
  longDate, netState, openingDateOptions, openingProblem, parseSignedMoney, paymentsCaption, pendingReconciliationText, percent1,
  shortMonth, collectionBadge, type FinanceReportDto,
} from "../financeReport";

describe("S11-06 conceptos, rangos y frases", () => {
  it("conceptos de ingreso en español, nunca la clave", () => {
    expect(conceptLabel("CURRENT_FEES", null, "2026-12")).toBe("Cuotas de mantenimiento de diciembre 2026");
    expect(conceptLabel("ARREARS", null, "2026-12")).toBe("Adeudos de meses anteriores");
    expect(conceptLabel("ADVANCE", null, "2026-12")).toBe("Cuotas adelantadas");
    expect(conceptLabel("EXTRAORDINARY", "Pintura", "2026-12")).toBe("Cuota extraordinaria: Pintura");
    expect(conceptLabel("EXTRAORDINARY_OTHER", null, "2026-12")).toBe("Otras cuotas extraordinarias");
    expect(conceptLabel("CREDIT", null, "2026-12")).toBe("Saldo a favor de unidades");
    expect(conceptLabel("RARO", null, "2026-12")).toBe("Otros ingresos");
    expect(["D1_30", "D31_60", "D61_90", "D90_PLUS"].map(agingLabel)).toEqual(["1 a 30 días", "31 a 60 días", "61 a 90 días", "Más de 90 días"]);
  });

  it("frase, saldo del mes y pagos por conciliar (singular y plural)", () => {
    expect(financeSentence("2026-12", 30000, 25000)).toBe("En diciembre 2026 entraron $30,000.00 y se pagaron $25,000.00: quedaron $5,000.00.");
    expect(financeSentence("2026-12", 30000, "31200.00")).toBe("En diciembre 2026 entraron $30,000.00 y se pagaron $31,200.00: faltaron $1,200.00.");
    expect(financeSentence("2026-10", 0, 0)).toBe("En octubre 2026 no hubo ingresos ni egresos.");
    expect(netState(30000, 25000)).toMatchObject({ label: "Superávit", tone: "success" });
    expect(netState(30000, 31200)).toMatchObject({ label: "Déficit", tone: "error", icon: "trending-down-outline" });
    expect(netState(0, 0)).toMatchObject({ label: "Sin movimientos", tone: "neutral" });
    expect(pendingReconciliationText(1, 1500)).toBe("Además hay 1 pago por conciliar por $1,500.00; se contará cuando se concilie.");
    expect(pendingReconciliationText(2, 3000)).toBe("Además hay 2 pagos por conciliar por $3,000.00; se contarán cuando se concilien.");
    expect(delinquentUnitsText(4, 20)).toBe("4 de 20 (20 %)");
    expect(percent1(24000, 30000)).toBe("80.0 %");
    expect(percent1(1, 0)).toBe("—");
    expect(paymentsCaption(1)).toBe("1 pago conciliado");
    expect(expensesCaption(4, 3)).toBe("4 egresos · 3 con comprobante");
    expect(collectionBadge(24000, 30000)?.label).toBe("Regular");
    expect(collectionBadge(0, 0)).toBeNull();
  });

  it("fechas de negocio sin zona: no se corren de día en ninguna zona horaria", () => {
    expect(longDate("2026-11-30")).toBe("30 de noviembre de 2026");
    expect(longDate("2026-12-01")).toBe("1 de diciembre de 2026");
    expect(shortMonth("2026-09")).toBe("sep 2026");
  });

  it("KPI del saldo: con saldo inicial, antes de él y sin él", () => {
    expect(balanceKpi({ mode: "OPENING", monthOpening: "34000.00", monthClosing: "39000.00", opening: { amount: 1, asOf: "2026-09-01" } }))
      .toEqual({ label: "Saldo final del mes", value: "$39,000.00", caption: "Saldo inicial del mes: $34,000.00" });
    expect(balanceKpi({ mode: "BEFORE_OPENING", opening: { amount: 1, asOf: "2027-01-01" } }))
      .toEqual({ label: "Saldo final del mes", value: "—", caption: "Sin datos antes del 1 de enero de 2027" });
    expect(balanceKpi({ mode: "NONE", cumulative: { since: "2026-09", income: 1, expenses: 1, net: "28000.00" } }))
      .toEqual({ label: "Acumulado desde sep 2026", value: "$28,000.00", caption: "Sin saldo inicial: solo lo registrado en Condomina." });
    expect(balanceKpi({ mode: "NONE", cumulative: { since: null, income: 0, expenses: 0, net: 0 } }).caption).toBe("Aún no hay movimientos registrados.");
  });

  it("archivo igual al del servidor", () => {
    expect(financeFileName("Torres del Sol", "2026-12", false)).toBe("reporte-financiero-torres-del-sol-2026-12.pdf");
    expect(financeFileName("Ñandú Árbol", "2026-11", true)).toBe("reporte-financiero-residentes-nandu-arbol-2026-11.pdf");
  });

  it("saldo inicial: monto con signo, fecha del día 1", () => {
    expect(parseSignedMoney("-1,200.50")).toBe(-1200.5);
    expect(parseSignedMoney("$ 30,000")).toBe(30000);
    expect(parseSignedMoney("0")).toBe(0);
    expect(parseSignedMoney("1.005")).toBeNaN();
    expect(openingProblem("", "2026-09-01")).toMatch(/Escribe el monto/);
    expect(openingProblem("abc", "2026-09-01")).toMatch(/monto válido/);
    expect(openingProblem("10", "2026-09-15")).toMatch(/fecha/);
    expect(openingProblem("-10", "2026-09-01")).toBeNull();
    const o = openingDateOptions("2026-12");
    expect(o).toHaveLength(24);
    expect(o[0]).toEqual({ value: "2026-12-01", label: "1 de diciembre de 2026" });
    expect(o[23].value).toBe("2025-01-01");
  });

  it("mes vacío", () => {
    const z = { count: 0, billed: 0, collected: 0 };
    const r = {
      income: { total: 0, payments: 0, byConcept: [] }, expenses: { total: 0, count: 0, withReceipt: 0, byCategory: [], items: [] },
      monthCharges: { regular: z, extraordinary: z }, delinquency: { amount: 0, units: 0, aging: [] },
    } as unknown as FinanceReportDto;
    expect(isEmptyReport(r)).toBe(true);
    expect(isEmptyReport({ ...r, delinquency: { amount: 1500, units: 1, aging: [] } })).toBe(false);
  });
});
