import {
  boardToReconcile, collectedDelta, currentPeriod, formatPercent, isDelinquencyHigh, joinBoards, periodLabel,
  periodMonth, shiftPeriod,
} from "../billingStats";

describe("S5-02 billingStats", () => {
  test("periodo actual en CDMX (a las 00:30 UTC del 1 de enero todavía es diciembre en CDMX)", () => {
    expect(currentPeriod(new Date("2027-01-01T00:30:00Z"))).toBe("2026-12");
    expect(currentPeriod(new Date("2026-12-16T00:00:00Z"))).toBe("2026-12");
  });

  test("shiftPeriod cruza años", () => {
    expect(shiftPeriod("2026-12", 1)).toBe("2027-01");
    expect(shiftPeriod("2026-01", -1)).toBe("2025-12");
    expect(shiftPeriod("2026-06", -6)).toBe("2025-12");
  });

  test("etiquetas en español", () => {
    expect(periodLabel("2026-12")).toBe("diciembre 2026");
    expect(periodLabel("2026-12", true)).toBe("Diciembre 2026");
    expect(periodMonth("2026-11")).toBe("noviembre");
  });

  test("delta vs. mes anterior", () => {
    expect(collectedDelta({ collected: "108.00", collectedPrevious: "100.00" })).toBe(8);
    expect(collectedDelta({ collected: 90, collectedPrevious: 100 })).toBe(-10);
    expect(collectedDelta({ collected: 90, collectedPrevious: "0.00" })).toBeNull();
  });

  test("umbral de morosidad > 15 %", () => {
    expect(isDelinquencyHigh(18.4)).toBe(true);
    expect(isDelinquencyHigh(15)).toBe(false);
    expect(isDelinquencyHigh(10)).toBe(false);
    expect(formatPercent(18.4)).toBe("18.4 %");
    expect(formatPercent(undefined)).toBe("0.0 %");
  });

  test("une condominios con byBoard por id y marca adeudo > 15 % de unidades", () => {
    const rows = joinBoards(
      [{ id: "b2", name: "Torres del Sol", supervisorName: "Ana" }, { id: "b1", name: "Arboledas" }],
      [{ boardId: "b2", units: 10, collectionRate: 70, delinquentUnits: 2, pendingPayments: 3 }, { boardId: "otro", units: 1, collectionRate: 1, delinquentUnits: 1 }],
    );
    expect(rows.map((r) => r.name)).toEqual(["Arboledas", "Torres del Sol"]);
    expect(rows[0]).toMatchObject({ units: 0, collectionRate: 0, delinquentHigh: false, supervisor: null });
    expect(rows[1]).toMatchObject({ units: 10, collectionRate: 70, delinquentUnits: 2, delinquentHigh: true, pendingPayments: 3 });
    expect(boardToReconcile(rows)?.id).toBe("b2");
    expect(boardToReconcile([rows[0]])).toBeNull();
  });
});
