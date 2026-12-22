/** UI-CONDOMINIOS (§A7.14): unión, orden, búsqueda y validación del nombre de la pantalla Condominios. */
import { joinBoardRows, matchesBoard, nameProblem, normalize, percentOrDash, sortBoards, toBoardItems } from "../boards";

const T = "000000000000000000000b01";
const A = "000000000000000000000b02";
const P = "000000000000000000000b03";
const boards = toBoardItems({ content: [
  { id: T, orgId: "o", name: "Torres del Sol", status: "ACTIVE", supervisorUserId: "u-sup", supervisorName: "Ana López", description: "Torres A y B" },
  { id: A, orgId: "o", name: "Arboledas", status: "ACTIVE" },
  { id: P, orgId: "o", name: "Los Pinos", status: "ARCHIVED" },
  { name: "sin id" },
] });
const billing = [
  { boardId: T, units: 40, collectionRate: 72.5, delinquentUnits: 8, pendingPayments: 3 },
  { boardId: A, units: 20, collectionRate: 95, delinquentUnits: 1, pendingPayments: 0 },
  { boardId: P, units: 10, collectionRate: 50, delinquentUnits: 0, pendingPayments: 1 },
];
const work = [
  { boardId: T, open: 5, inProgress: 1, overdue: 2 },
  { boardId: A, open: 1, inProgress: 0, overdue: 0 },
];

describe("toBoardItems", () => {
  it("descarta sin id, marca archivados y nunca deja el nombre vacío", () => {
    expect(boards.map((b) => b.id)).toEqual([T, A, P]);
    expect(boards[2].archived).toBe(true);
    expect(toBoardItems([{ id: "x", name: "  " }])[0].name).toBe("Condominio sin nombre");
    expect(toBoardItems(null)).toEqual([]);
  });
});

describe("joinBoardRows", () => {
  it("une por boardId; faltantes → null; archivado → null en cobranza y tareas", () => {
    const rows = joinBoardRows(boards, billing, work);
    const t = rows.find((r) => r.id === T)!;
    expect(t).toMatchObject({ units: 40, collectionRate: 72.5, pendingPayments: 3, open: 5, overdue: 2 });
    const p = rows.find((r) => r.id === P)!;
    expect(p).toMatchObject({ units: null, collectionRate: null, open: null, overdue: null, pendingPayments: 0 });
    const none = joinBoardRows(boards, null, null).find((r) => r.id === A)!;
    expect(none).toMatchObject({ units: null, collectionRate: null, open: null, overdue: null });
  });
  it("0 unidades = sin cuotas este mes → '—'", () => {
    const r = joinBoardRows(boards, [{ boardId: A, units: 0, collectionRate: 0, delinquentUnits: 0 }], [])[1];
    expect(r.units).toBeNull();
    expect(r.collectionRate).toBeNull();
    expect(percentOrDash(r.collectionRate)).toBe("—");
    expect(percentOrDash(72.5)).toBe("73 %");
  });
});

describe("sortBoards", () => {
  const extra = toBoardItems([{ id: "z", name: "Álamos", status: "ACTIVE" }]);
  const rows = joinBoardRows([...boards.filter((b) => !b.archived), ...extra], billing, work);
  it("nombre con localeCompare es (Á junto a A)", () => {
    expect(sortBoards(rows, "name").map((r) => r.name)).toEqual(["Álamos", "Arboledas", "Torres del Sol"]);
  });
  it("menor cobranza con los '—' al final", () => {
    expect(sortBoards(rows, "collection").map((r) => r.name)).toEqual(["Torres del Sol", "Arboledas", "Álamos"]);
  });
  it("más tareas vencidas primero", () => {
    expect(sortBoards(rows, "overdue")[0].name).toBe("Torres del Sol");
  });
});

describe("búsqueda", () => {
  it("sin acentos ni mayúsculas, por nombre, descripción o supervisor", () => {
    expect(normalize("  López  ÁRBOL ")).toBe("lopez arbol");
    expect(boards.filter((b) => matchesBoard(b, "ana")).map((b) => b.id)).toEqual([T]);
    expect(boards.filter((b) => matchesBoard(b, "LOPEZ")).map((b) => b.id)).toEqual([T]);
    expect(boards.filter((b) => matchesBoard(b, "torres a")).map((b) => b.id)).toEqual([T]);
    expect(boards.filter((b) => matchesBoard(b, "zzz"))).toEqual([]);
    expect(boards.filter((b) => matchesBoard(b, " "))).toHaveLength(3);
  });
});

describe("nameProblem", () => {
  it("vacío, corto, largo y duplicado (también contra archivados), excluyendo el que se edita", () => {
    expect(nameProblem("", boards)).toBe("Escribe el nombre del condominio.");
    expect(nameProblem("   ", boards)).toBe("Escribe el nombre del condominio.");
    expect(nameProblem("to", boards)).toBe("Usa al menos 3 caracteres.");
    expect(nameProblem("x".repeat(81), boards)).toBe("Usa como máximo 80 caracteres.");
    expect(nameProblem("torres del sol", boards)).toBe("Ya tienes un condominio con este nombre.");
    expect(nameProblem("  LOS   pinos ", boards)).toBe("Ya tienes un condominio con este nombre.");
    expect(nameProblem("Árboledas", boards)).toBe("Ya tienes un condominio con este nombre.");
    expect(nameProblem("Torres del Sol", boards, T)).toBeNull();
    expect(nameProblem("Bosques", boards)).toBeNull();
  });
});
