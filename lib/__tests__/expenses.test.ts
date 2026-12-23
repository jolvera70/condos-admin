/** UI-PERSONAL V-3: periodo y fecha en CDMX, totales y validación de Egresos. */
import { todayCdmx } from "../../components/tasks/logic";
import { expenseKpis, expenseProblems, periodOptions } from "../expenses";

describe("periodo y hoy en CDMX", () => {
  it("31 dic 2026 19:30 CDMX → diciembre 2026 y 2026-12-31 (no el mes ni el día siguiente)", () => {
    const now = new Date("2027-01-01T01:30:00Z");
    expect(periodOptions(now)[0]).toEqual({ value: "2026-12", label: "diciembre 2026" });
    expect(periodOptions(now)).toHaveLength(12);
    expect(periodOptions(now)[11].value).toBe("2026-01");
    expect(todayCdmx(now)).toBe("2026-12-31");
  });
});
describe("expenseKpis", () => {
  it("solo cuenta los vigentes y calcula la mayor categoría", () => {
    const k = expenseKpis([
      { id: "1", category: "MAINTENANCE", amount: "4500.00", status: "ACTIVE" },
      { id: "2", category: "SERVICES", amount: "2300.10", status: "ACTIVE" },
      { id: "3", category: "SERVICES", amount: "9999", status: "CANCELLED" },
    ]);
    expect(k).toEqual({ total: 6800.1, count: 2, topCategory: "Mantenimiento", topAmount: 4500 });
    expect(expenseKpis([]).topCategory).toBeNull();
  });
});
describe("expenseProblems", () => {
  const ok = { concept: "Luz", category: "SERVICES", provider: "", amount: "10", date: "2026-12-22", method: "TRANSFER", notes: "" };
  it("sin categoría, fecha futura o monto 0 no se envía", () => {
    expect(expenseProblems(ok, "2026-12-22")).toEqual({});
    expect(expenseProblems({ ...ok, category: "" }, "2026-12-22").category).toBe("Elige una categoría.");
    expect(expenseProblems({ ...ok, date: "2026-12-23" }, "2026-12-22").date).toBe("La fecha no puede ser posterior a hoy.");
    expect(expenseProblems({ ...ok, amount: "0" }, "2026-12-22").amount).toBeDefined();
    expect(expenseProblems({ ...ok, concept: "ab" }, "2026-12-22").concept).toBeDefined();
  });
});
