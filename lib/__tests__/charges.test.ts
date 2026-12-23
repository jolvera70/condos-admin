/** UI-PERSONAL (OP-3): vencidos y parciales aparecen, con su saldo, y el monto suma saldos. */
import { chargeBalance, naturalCompare, openCharges, parseMoneyInput, sumBalances } from "../charges";

const list = [
  { id: "pend", amount: "1200.00", paidAmount: "0.00", dueDate: "2027-01-10T06:00:00Z", status: "PENDING" },
  { id: "part", amount: "1500.00", paidAmount: "500.00", dueDate: "2026-12-10T06:00:00Z", status: "PARTIALLY_PAID" },
  { id: "over", amount: "1200.00", paidAmount: "0.00", dueDate: "2026-11-10T06:00:00Z", status: "OVERDUE" },
  { id: "over2", amount: "100.10", paidAmount: "0.00", dueDate: "2026-12-01T06:00:00Z", status: "OVERDUE" },
  { id: "paid", amount: "1200.00", paidAmount: "1200.00", status: "PAID" },
  { id: "canc", amount: "300.00", status: "CANCELLED" },
];

describe("openCharges", () => {
  it("incluye vencidos y parciales; vencidos primero y luego por vencimiento", () => {
    expect(openCharges(list).map((c) => c.id)).toEqual(["over", "over2", "part", "pend"]);
  });
});
describe("chargeBalance / sumBalances", () => {
  it("el parcial de 1500 con 500 pagados debe 1000", () => {
    expect(chargeBalance(list[1])).toBe(1000);
    expect(chargeBalance({ id: "x", amount: 10, paidAmount: 20 })).toBe(0);
  });
  it("suma saldos sin errores de redondeo", () => {
    expect(sumBalances(list, ["over", "part"])).toBe(2200);
    expect(sumBalances(list, ["over2", "part"])).toBe(1100.1);
    expect(sumBalances(list, [])).toBe(0);
  });
});
describe("parseMoneyInput", () => {
  it("acepta separadores comunes y rechaza basura", () => {
    expect(parseMoneyInput("1,000.50")).toBe(1000.5);
    expect(parseMoneyInput("$ 2200")).toBe(2200);
    expect(parseMoneyInput("12,5")).toBe(12.5);
    expect(parseMoneyInput("")).toBeNaN();
    expect(parseMoneyInput("abc")).toBeNaN();
    expect(parseMoneyInput("1.234")).toBeNaN();
  });
});
describe("naturalCompare", () => {
  it("Casa 2 antes que Casa 10", () => {
    expect(["Casa 10", "casa 2", "Casa 1"].sort(naturalCompare)).toEqual(["Casa 1", "casa 2", "Casa 10"]);
  });
});
