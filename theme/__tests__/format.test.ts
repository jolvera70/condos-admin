/**
 * QA-S3-06d / U4: formato de fechas y dinero independiente de la zona del proceso.
 * `npm test` lo corre con TZ=UTC, TZ=America/Mexico_City y TZ=Asia/Tokyo.
 */
import {
  chargeStatusLabel, daysUntil, formatClabeGroups, formatDate, formatMoney, greetingName, parseDateOnly,
  paymentMethodLabel, reconciliationLabel, relativeDue, timeAgo,
} from "../format";

describe("formatDate", () => {
  it("fecha sin hora no se corre un día (U4)", () => {
    expect(formatDate("2026-12-20")).toBe("20 dic 2026");
    expect(formatDate("2026-12-31")).toBe("31 dic 2026");
    expect(formatDate("2027-01-01")).toBe("1 ene 2027");
  });
  it("instantes UTC se muestran en CDMX (bordes 00:00 y 23:59)", () => {
    expect(formatDate("2026-12-20T05:59:00Z")).toBe("19 dic 2026");
    expect(formatDate("2026-12-20T06:00:00Z")).toBe("20 dic 2026");
    expect(formatDate("2026-12-21T05:59:59Z")).toBe("20 dic 2026");
    expect(formatDate("2027-01-01T05:59:59Z")).toBe("31 dic 2026");
    expect(formatDate("2027-01-01T06:00:00Z")).toBe("1 ene 2027");
  });
  it("vacío o inválido → raya", () => {
    expect(formatDate(null)).toBe("—");
    expect(formatDate("no-es-fecha")).toBe("—");
    expect(parseDateOnly("")).toBeNull();
  });
});

describe("relativeDue / daysUntil", () => {
  const now = new Date("2026-12-16T00:00:00Z"); // 15 dic 18:00 CDMX
  it("vence en 5 días", () => {
    expect(relativeDue("2026-12-20T06:00:00Z", now)).toBe("vence en 5 días");
    expect(relativeDue("2026-12-20", now)).toBe("vence en 5 días");
  });
  it("mañana, hoy y vencido", () => {
    const late = new Date("2026-12-20T05:59:00Z"); // 19 dic 23:59 CDMX
    expect(relativeDue("2026-12-20", late)).toBe("vence mañana");
    expect(relativeDue("2026-12-20", new Date("2026-12-20T06:00:00Z"))).toBe("vence hoy");
    expect(relativeDue("2026-12-17", new Date("2026-12-20T18:00:00Z"))).toBe("venció hace 3 días");
    expect(daysUntil(null)).toBeNull();
  });
});

describe("formatMoney", () => {
  it("dos decimales y separador de miles", () => {
    expect(formatMoney(2700)).toBe("$2,700.00");
    expect(formatMoney("1800.00")).toBe("$1,800.00");
    expect(formatMoney(0)).toBe("$0.00");
    expect(formatMoney(1234567.891)).toBe("$1,234,567.89");
    expect(formatMoney(-900)).toBe("-$900.00");
    expect(formatMoney(15400, { decimals: 0 })).toBe("$15,400");
    expect(formatMoney(undefined)).toBe("$0.00");
  });
});

describe("enums en español (A3)", () => {
  it("cargos, conciliación y métodos", () => {
    expect(["PENDING", "PAID", "PARTIALLY_PAID", "OVERDUE", "CANCELLED"].map(chargeStatusLabel))
      .toEqual(["Pendiente", "Pagado", "Pago parcial", "Vencido", "Cancelado"]);
    expect(["PENDING", "RECONCILED", "REJECTED"].map(reconciliationLabel))
      .toEqual(["En revisión", "Confirmado", "Rechazado"]);
    expect(["TRANSFER", "CASH", "CARD", "DEPOSIT", "OTHER"].map(paymentMethodLabel))
      .toEqual(["Transferencia", "Efectivo", "Tarjeta", "Depósito", "Otro"]);
  });
  it("un valor desconocido nunca se muestra crudo (QA-S3-06e)", () => {
    expect(chargeStatusLabel("REFUNDED")).toBe("Sin estado");
    expect(reconciliationLabel(undefined)).toBe("Sin estado");
    expect(paymentMethodLabel("CRYPTO")).toBe("Otro");
  });
});

describe("otros", () => {
  it("CLABE agrupada y saludo", () => {
    expect(formatClabeGroups("012180000000000015")).toBe("0121 8000 0000 0000 15");
    expect(greetingName({ name: "Ana María López" })).toBe("Ana");
    expect(greetingName({ name: null })).toBe("");
    expect(greetingName({ name: "  " })).toBe("");
  });
});

describe("timeAgo", () => {
  it("relativo y fecha después de una semana", () => {
    const now = new Date("2026-12-16T00:00:00Z");
    expect(timeAgo("2026-12-15T22:00:00Z", now)).toBe("hace 2 horas");
    expect(timeAgo("2026-12-13T00:00:00Z", now)).toBe("hace 3 días");
    expect(timeAgo("2026-11-01T18:00:00Z", now)).toBe("1 nov 2026");
  });
});
