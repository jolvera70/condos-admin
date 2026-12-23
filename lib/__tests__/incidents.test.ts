/** UI-CONDOMINO CO-1: incidencias del condómino (filtro por condominio, pestañas y validación). */
import { incidentDetailsProblem, incidentSaveError, incidentTitleProblem, incidentsOfBoard, isOpenIncident } from "../incidents";

describe("incidentsOfBoard", () => {
  const list = [
    { id: "a", boardId: "b1", status: "OPEN", createdAt: "2026-12-01T10:00:00Z" },
    { id: "b", boardId: "b2", status: "OPEN", createdAt: "2026-12-05T10:00:00Z" },
    { id: "c", boardId: "b1", status: "DONE", createdAt: "2026-12-10T10:00:00Z" },
  ];
  it("solo las del condominio de la unidad, de la más nueva a la más vieja", () => {
    expect(incidentsOfBoard(list, "b1").map((t) => t.id)).toEqual(["c", "a"]);
    expect(incidentsOfBoard(list, "b3")).toEqual([]);
  });
  it("S11-03: con unidad, solo las de esa unidad (las sin unidad se muestran)", () => {
    const withUnits = [
      { id: "x", boardId: "b1", unitId: "u1", createdAt: "2026-12-03T10:00:00Z" },
      { id: "y", boardId: "b1", unitId: "u2", createdAt: "2026-12-02T10:00:00Z" },
      { id: "z", boardId: "b1", unitId: null, createdAt: "2026-12-01T10:00:00Z" },
    ];
    expect(incidentsOfBoard(withUnits, "b1", "u1").map((t) => t.id)).toEqual(["x", "z"]);
    expect(incidentsOfBoard(withUnits, "b1").map((t) => t.id)).toEqual(["x", "y", "z"]);
  });
  it("abiertas = recibidas o en atención", () => {
    expect(["OPEN", "IN_PROGRESS", "DONE", "CANCELED", "ARCHIVED", undefined].map((status) => isOpenIncident({ status })))
      .toEqual([true, true, false, false, false, false]);
  });
});

describe("validación y errores", () => {
  it("¿Qué pasa? de 3 a 120 caracteres", () => {
    expect(incidentTitleProblem("  ")).toBe("Escribe qué pasa.");
    expect(incidentTitleProblem("ab")).toBe("Escribe al menos 3 caracteres.");
    expect(incidentTitleProblem("abc")).toBeNull();
    expect(incidentTitleProblem("x".repeat(121))).toBe("Máximo 120 caracteres.");
    expect(incidentDetailsProblem("x".repeat(1001))).toBe("Máximo 1000 caracteres.");
    expect(incidentDetailsProblem("")).toBeNull();
  });
  it("nunca el mensaje del servidor", () => {
    expect(incidentSaveError(403)).toBe("No tienes permiso para hacer este cambio.");
    expect(incidentSaveError(400)).toMatch(/Revisa/);
    expect(incidentSaveError(500)).toBe("No pudimos guardar. Inténtalo de nuevo.");
    expect(incidentSaveError()).toBe("No pudimos guardar. Inténtalo de nuevo.");
  });
});
