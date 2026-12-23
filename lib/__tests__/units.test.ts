/** UI-PERSONAL V-1: identificador duplicado sin importar mayúsculas ni acentos, orden natural y búsqueda. */
import { activeCountText, identifierProblem, matchesUnit, sortUnits } from "../units";

const all = [
  { id: "1", identifier: "Casa 12", ownerName: "Lucía Pérez", status: "ACTIVE" },
  { id: "2", identifier: "Casa 2", status: "ACTIVE" },
  { id: "3", identifier: "Depto Ñandú", status: "INACTIVE" },
];

describe("identifierProblem", () => {
  it("vacío, largo y duplicado (incluidas las dadas de baja)", () => {
    expect(identifierProblem("  ", all)).toBe("Escribe el identificador de la unidad.");
    expect(identifierProblem("x".repeat(41), all)).toBe("Usa 40 caracteres o menos.");
    expect(identifierProblem("casa 12", all)).toBe("Ya existe una unidad con ese identificador en este condominio.");
    expect(identifierProblem("DEPTO NANDU", all)).toBe("Ya existe una unidad con ese identificador en este condominio.");
    expect(identifierProblem("Casa 12", all, "1")).toBeNull();
    expect(identifierProblem("Casa 13", all)).toBeNull();
  });
});
describe("sortUnits / matchesUnit / activeCountText", () => {
  it("orden natural, búsqueda por unidad o propietario y plural", () => {
    expect(sortUnits(all).map((u) => u.id)).toEqual(["2", "1", "3"]);
    expect(matchesUnit(all[0], "lucia")).toBe(true);
    expect(matchesUnit(all[1], "lucia")).toBe(false);
    expect(activeCountText(1, "Torres")).toBe("1 activa en Torres");
    expect(activeCountText(3, "Torres")).toBe("3 activas en Torres");
  });
});

describe("S10-03 (ARQ-68): personas con acceso por unidad", () => {
  const { residentIds, accessLabel, canAddResident, MAX_RESIDENTS } = require("../units");
  it("lee la lista y, si el servidor es previo, el campo viejo", () => {
    expect(residentIds({ id: "a", residentUserId: "c1", residentUserIds: ["c1", "c2"] })).toEqual(["c1", "c2"]);
    expect(residentIds({ id: "a", residentUserId: "c1" })).toEqual(["c1"]);
    expect(residentIds({ id: "a", residentUserIds: [] })).toEqual([]);
    expect(residentIds(null)).toEqual([]);
  });
  it("'Sin acceso' / 'n de 4' y si hay lugar (solo unidades activas)", () => {
    expect(MAX_RESIDENTS).toBe(4);
    expect(accessLabel({ id: "a" })).toBe("Sin acceso");
    expect(accessLabel({ id: "a", residentUserIds: ["c1", "c2"] })).toBe("2 de 4");
    expect(canAddResident({ id: "a", residentUserIds: ["1", "2", "3"], status: "ACTIVE" })).toBe(true);
    expect(canAddResident({ id: "a", residentUserIds: ["1", "2", "3", "4"], status: "ACTIVE" })).toBe(false);
    expect(canAddResident({ id: "a", status: "INACTIVE" })).toBe(false);
  });
});
