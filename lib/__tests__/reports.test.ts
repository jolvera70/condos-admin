/** S9-05: lógica pura de Reportes (reloj 18 dic 2026 10:42 CDMX). Corre en 3 zonas horarias. */
import { BOM, csvCell, csvMoney, toCsv } from "../csv";
import {
  attention, categoryRows, collectionCsv, collectionRows, collectionTone, collectionTotals, csvFileName, expenseRows,
  expensesCsv, isValidPeriod, periodOptions, periodRange, toBoards, trendPeriods, weeksOfMonth, workRows,
} from "../reports";
import { expenseCategoryLabel } from "../../theme/format";

const NOW = new Date("2026-12-18T16:42:00Z");
const T = "000000000000000000000b01";
const A = "000000000000000000000b02";
const boards = toBoards({ content: [
  { id: T, name: "Torres del Sol", status: "ACTIVE" },
  { id: A, name: "Arboledas", status: "ACTIVE" },
  { id: "x", name: "Viejo", status: "ARCHIVED" },
] });
const collection = [
  { boardId: T, billed: "120000.00", collected: "96000.00" },
  { boardId: A, billed: "45000.00", collected: "22500.00" },
  { boardId: "desconocido", billed: "999", collected: "1" },
];
const expenses = [{ boardId: T, totalExpenses: "38500.00" }, { boardId: A, totalExpenses: "12000.00" }];

describe("periodos", () => {
  it("12 meses hasta el actual en CDMX, con etiqueta en español", () => {
    const o = periodOptions(NOW);
    expect(o).toHaveLength(12);
    expect(o[0]).toEqual({ value: "2026-12", label: "Diciembre 2026" });
    expect(o[11]).toEqual({ value: "2026-01", label: "Enero 2026" });
    expect(isValidPeriod("2026-11", NOW)).toBe(true);
    expect(isValidPeriod("2027-01", NOW)).toBe(false);
    expect(isValidPeriod("basura", NOW)).toBe(false);
  });
  it("mes en curso hasta hoy; mes cerrado completo", () => {
    expect(periodRange("2026-12", NOW)).toEqual({ from: "2026-12-01", to: "2026-12-18", monthEnd: "2026-12-31" });
    expect(periodRange("2026-11", NOW)).toEqual({ from: "2026-11-01", to: "2026-11-30", monthEnd: "2026-11-30" });
    expect(periodRange("2024-02", NOW).to).toBe("2024-02-29");
    // 1 ene 2027 01:00 CDMX (07:00 UTC): sigue siendo enero en CDMX
    expect(periodRange("2027-01", new Date("2027-01-01T07:00:00Z")).to).toBe("2027-01-01");
  });
  it("tendencia de 6 meses que termina en el periodo", () => {
    expect(trendPeriods("2026-03")).toEqual(["2025-10", "2025-11", "2025-12", "2026-01", "2026-02", "2026-03"]);
  });
});

describe("uniones", () => {
  it("toBoards descarta archivados y ordena por nombre", () => {
    expect(boards.map((b) => b.name)).toEqual(["Arboledas", "Torres del Sol"]);
  });
  it("cobranza de peor a mejor, sin filas de condominios desconocidos", () => {
    const rows = collectionRows(boards, collection);
    expect(rows.map((r) => [r.name, r.pct])).toEqual([["Arboledas", 50], ["Torres del Sol", 80]]);
    expect(collectionTotals(rows)).toEqual({ billed: 165000, collected: 118500, pending: 46500, pct: 71.8, withBalance: 2 });
  });
  it("condominio sin cuotas: 0 y al final", () => {
    const rows = collectionRows(boards, [collection[0]]);
    expect(rows.map((r) => [r.name, r.billed])).toEqual([["Torres del Sol", 120000], ["Arboledas", 0]]);
  });
  it("tono de cobranza con umbrales 90 / 70", () => {
    expect(collectionTone(90).label).toBe("Bien");
    expect(collectionTone(89.9).label).toBe("Regular");
    expect(collectionTone(70).tone).toBe("warning");
    expect(collectionTone(69.9)).toEqual({ tone: "error", icon: "alert-circle-outline", label: "Baja" });
  });
  it("gastos: de mayor a menor con cobrado menos egresos y % del total", () => {
    const rows = expenseRows(boards, expenses, collection);
    expect(rows.map((r) => [r.name, r.expenses, r.balance, r.share])).toEqual([
      ["Torres del Sol", 38500, 57500, 76.2], ["Arboledas", 12000, 10500, 23.8]]);
  });
  it("categorías traducidas; OTHER y desconocidas → Otros", () => {
    const rows = categoryRows([{ category: "PAYROLL", total: "20500" }, { category: "SERVICES", total: "30000" },
      { category: "OTHER", total: "10" }, { category: "NUEVA", total: "5" }]);
    expect(rows.map((r) => [r.label, r.total])).toEqual([["Servicios", 30000], ["Nómina", 20500], ["Otros", 15]]);
    expect(expenseCategoryLabel(null)).toBe("Otros");
  });
  it("trabajo: vencidas desc, luego abiertas; sin datos → 0", () => {
    const rows = workRows(boards, { byBoard: [{ boardId: T, open: 2, inProgress: 1, overdue: 1, doneInPeriod: 0 }] });
    expect(rows.map((r) => [r.name, r.overdue, r.open])).toEqual([["Torres del Sol", 1, 2], ["Arboledas", 0, 0]]);
  });
});

describe("Necesitan atención", () => {
  it("cobranza < 70 % con facturado > 0", () => {
    const a = attention(boards, { collection, expenses });
    expect(a).toEqual([{ boardId: A, name: "Arboledas", reasons: [{ tab: "collection", text: "Cobranza de 50.0 %" }] }]);
  });
  it("≥ 3 vencidas solo si cargó Trabajo; egresos > cobrado; primero los de más motivos", () => {
    const work = { byBoard: [
      { boardId: T, open: 5, inProgress: 0, overdue: 3, doneInPeriod: 0 },
      { boardId: A, open: 2, inProgress: 0, overdue: 2, doneInPeriod: 0 },
    ] };
    const a = attention(boards, { collection, expenses: [{ boardId: T, totalExpenses: "100000" }], work });
    expect(a[0]).toEqual({ boardId: T, name: "Torres del Sol", reasons: [
      { tab: "work", text: "3 tareas vencidas" }, { tab: "expenses", text: "Gastó más de lo que cobró" }] });
    expect(a[1].name).toBe("Arboledas");
    expect(a[1].reasons.map((r) => r.tab)).toEqual(["collection"]);
  });
  it("una fuente que no cargó no se evalúa; sin facturado no hay regla de cobranza", () => {
    expect(attention(boards, { collection: null, expenses })).toEqual([]);
    expect(attention(boards, { collection: [{ boardId: A, billed: 0, collected: 0 }], expenses: null })).toEqual([]);
  });
  it("máximo 5", () => {
    const many = toBoards(Array.from({ length: 8 }, (_, i) => ({ id: `b${i}`, name: `C${i}` })));
    const col = many.map((b) => ({ boardId: b.id, billed: 100, collected: 10 }));
    expect(attention(many, { collection: col })).toHaveLength(5);
  });
});

describe("semanas del mes (lunes a domingo, CDMX)", () => {
  it("diciembre 2026 → 5 columnas, de 1–6 dic a 28–31 dic", () => {
    const w = weeksOfMonth("2026-12", [{ date: "2026-12-01", done: 1 }, { date: "2026-12-06", done: 2 }, { date: "2026-12-07", done: 4 },
      { date: "2026-12-31", done: 1 }, { date: "2026-11-30", done: 9 }]);
    expect(w.map((x) => x.label)).toEqual(["1–6 dic", "7–13 dic", "14–20 dic", "21–27 dic", "28–31 dic"]);
    expect(w.map((x) => x.value)).toEqual([3, 4, 0, 0, 1]);
  });
  it("febrero 2026 empieza en domingo: '1 feb' sola", () => {
    const w = weeksOfMonth("2026-02", []);
    expect(w[0].label).toBe("1 feb");
    expect(w).toHaveLength(5);
  });
});

describe("CSV", () => {
  it("toCsv: BOM, comillas RFC 4180, comas y saltos", () => {
    const s = toCsv(["a", "b"], [['Torre "A", sur', 1], ["línea\nnueva", null]]);
    expect(s.startsWith(BOM)).toBe(true);
    expect(s.slice(1).split("\r\n")).toEqual(["a,b", '"Torre ""A"", sur",1', '"línea\nnueva",', ""]);
    expect(csvCell(NaN)).toBe("");
    expect(csvMoney(1234.5)).toBe("1234.50");
  });
  it("cobranza y gastos en español, montos con 2 decimales y sin ids", () => {
    const c = collectionCsv(collectionRows(boards, collection));
    expect(c.slice(1).split("\r\n").slice(0, 3)).toEqual([
      "Condominio,Facturado,Cobrado,Pendiente,Cobranza (%)",
      "Arboledas,45000.00,22500.00,22500.00,50.0",
      "Torres del Sol,120000.00,96000.00,24000.00,80.0",
    ]);
    expect(c).not.toContain(T);
    const g = expensesCsv(expenseRows(boards, expenses, collection));
    expect(g.slice(1).split("\r\n")[0]).toBe("Condominio,Egresos,Cobrado,Cobrado menos egresos,% del total de egresos");
    expect(csvFileName("cobranza", "2026-12")).toBe("cobranza-2026-12.csv");
    expect(csvFileName("gastos", "2026-12", "Arboledas")).toBe("gastos-2026-12-Arboledas.csv");
  });
});
