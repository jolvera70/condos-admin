/** UI-USUARIOS (§B6.15): rol y estado por organización, quién actúa sobre quién, filtros y unidades. */
import {
  canActOn, canReactivate, emailProblem, filterPeople, fullNameProblem, roleInOrg, staffRoleOptions, statusInOrg, tabCounts,
  toPeople, unitIndex, NO_UNIT, type PeopleFilter,
} from "../people";
import { roleLabel, userStatusLabel } from "../../theme/format";

const ORG = "000000000000000000000a01";
const OTHER = "000000000000000000000a02";
const me = (role: string, id = "u-me") => ({ id, roles: [role], orgs: [{ orgId: ORG, role }] });
const p = (id: string, fullName: string, role: string, status = "ACTIVE", email = `${id}@example.test`) =>
  ({ id, fullName, email, orgs: [{ orgId: ORG, role, status }] });

const list = [
  p("u-me", "Yo Admin", "ADMINISTRADOR"),
  p("u1", "Laura Méndez", "ADMINISTRADOR"),
  p("u2", "Ana López", "SUPERVISOR"),
  p("u3", "Pedro Ramírez", "OPERATIVO"),
  p("u4", "Mario Soto", "OPERATIVO", "SUSPENDED"),
  p("c1", "Sofía Núñez", "CONDOMINO"),
  p("c2", "Raúl Gómez", "CONDOMINO"),
  p("c3", "Elena Ríos", "CONDOMINO", "ARCHIVED"),
];
const units = unitIndex([{ id: "b1", name: "Torres del Sol" }, { id: "b2", name: "Arboledas" }], {
  b1: [{ id: "x", identifier: "Torre A-302", residentUserId: "c1" }, { id: "y", identifier: "Torre B-1" }],
  b2: undefined,
});
const people = toPeople(list, ORG, units);

describe("roleInOrg / statusInOrg", () => {
  it("usa la asignación de esta org y no roles[0]; desconocido → null", () => {
    const u = { id: "z", roles: ["SUPERADMIN"], orgs: [{ orgId: OTHER, role: "ADMINISTRADOR" }, { orgId: ORG, role: "SUPERVISOR", status: "SUSPENDED" }] };
    expect(roleInOrg(u, ORG)).toBe("SUPERVISOR");
    expect(statusInOrg(u, ORG)).toBe("SUSPENDED");
    expect(roleInOrg({ id: "z", orgs: [{ orgId: ORG, role: "JEFE" }] }, ORG)).toBeNull();
    expect(roleInOrg({ id: "z", roles: ["OPERATIVO"] }, ORG)).toBeNull();
    expect(statusInOrg({ id: "z" }, ORG)).toBe("ACTIVE");
  });
  it("etiquetas en español; nunca el enum", () => {
    expect(roleLabel("ADMINISTRADOR")).toBe("Administrador");
    expect(roleLabel("CONDOMINO")).toBe("Condómino");
    expect(roleLabel("JEFE")).toBe("Sin rol");
    expect(userStatusLabel("ARCHIVED")).toBe("Desactivado");
    expect(userStatusLabel("SUSPENDED")).toBe("Suspendido");
    expect(userStatusLabel("X")).toBe("Sin estado");
  });
});

describe("canActOn", () => {
  it("ADMIN sobre ADMIN = false; ADMIN sobre SUPERVISOR = true; SUPERVISOR sobre OPERATIVO = true; nadie sobre sí mismo", () => {
    expect(canActOn(me("ADMINISTRADOR"), ORG, { id: "u1", role: "ADMINISTRADOR" })).toBe(false);
    expect(canActOn(me("ADMINISTRADOR"), ORG, { id: "u2", role: "SUPERVISOR" })).toBe(true);
    expect(canActOn(me("SUPERVISOR"), ORG, { id: "u3", role: "OPERATIVO" })).toBe(true);
    expect(canActOn(me("SUPERVISOR"), ORG, { id: "u2b", role: "SUPERVISOR" })).toBe(false);
    expect(canActOn(me("SUPERVISOR"), ORG, { id: "c1", role: "CONDOMINO" })).toBe(true);
    expect(canActOn(me("ADMINISTRADOR", "u2"), ORG, { id: "u2", role: "SUPERVISOR" })).toBe(false);
    expect(canActOn(me("ADMINISTRADOR"), ORG, { id: "z", role: null })).toBe(false);
    expect(canActOn(me("OPERATIVO"), ORG, { id: "c1", role: "CONDOMINO" })).toBe(false);
  });
  it("roles de personal asignables y reactivación según el servidor", () => {
    expect(staffRoleOptions(me("ADMINISTRADOR"), ORG)).toEqual(["SUPERVISOR", "OPERATIVO"]);
    expect(staffRoleOptions(me("SUPERVISOR"), ORG)).toEqual(["OPERATIVO"]);
    expect(canReactivate(me("ADMINISTRADOR"), ORG, "SUSPENDED")).toBe(true);
    expect(canReactivate(me("ADMINISTRADOR"), ORG, "ARCHIVED")).toBe(false);
    expect(canReactivate(me("SUPERADMIN"), ORG, "ARCHIVED")).toBe(true);
  });
});

describe("filterPeople", () => {
  const base: PeopleFilter = { tab: "staff", search: "", role: "", board: "", status: "active" };
  const ids = (f: Partial<PeopleFilter>) => filterPeople(people, { ...base, ...f }).map((x) => x.id);
  it("pestañas y estados: Activos por defecto; Todos sin desactivados; Desactivados aparte", () => {
    expect(ids({})).toEqual(["u2", "u1", "u3", "u-me"]);
    expect(ids({ status: "all" })).toContain("u4");
    expect(ids({ status: "suspended" })).toEqual(["u4"]);
    expect(ids({ tab: "condominos", status: "all" })).toEqual(["c2", "c1"]);
    expect(ids({ tab: "condominos", status: "archived" })).toEqual(["c3"]);
    expect(tabCounts(people)).toEqual({ staff: 5, condominos: 2 });
  });
  it("búsqueda sin acentos por nombre o correo; rol y condominio", () => {
    expect(ids({ search: "mendez" })).toEqual(["u1"]);
    expect(ids({ search: "U3@EXAMPLE" })).toEqual(["u3"]);
    expect(ids({ role: "SUPERVISOR" })).toEqual(["u2"]);
    expect(ids({ tab: "condominos", board: "b1" })).toEqual(["c1"]);
    expect(ids({ tab: "condominos", board: NO_UNIT })).toEqual(["c2"]);
  });
});

describe("unitIndex", () => {
  it("residente → condominio y unidad; sin residente se ignora; condominio sin unidades no rompe", () => {
    expect(units.get("c1")).toEqual({ boardId: "b1", boardName: "Torres del Sol", identifier: "Torre A-302" });
    expect(units.size).toBe(1);
  });
});

describe("validación de invitación", () => {
  it("nombre y correo (formato, minúsculas y duplicado)", () => {
    expect(fullNameProblem(" ")).toBe("Escribe el nombre completo.");
    expect(fullNameProblem("Al")).toBe("Usa al menos 3 caracteres.");
    expect(fullNameProblem("Luis Pérez")).toBeNull();
    expect(emailProblem("", people)).toBe("Escribe el correo.");
    expect(emailProblem("luis@", people)).toMatch(/correo válido/);
    expect(emailProblem(" U3@Example.test ", people)).toBe("Esta persona ya tiene acceso.");
    expect(emailProblem("u3@example.test", people, "u3")).toBeNull();
    expect(emailProblem("nuevo@example.test", people)).toBeNull();
  });
});

describe("unitIndex con varias personas por unidad (S10-03)", () => {
  it("todas las personas de residentUserIds quedan ligadas a su unidad", () => {
    const idx = unitIndex([{ id: "b1", name: "Torres del Sol" }], { b1: [{ id: "x", identifier: "A-1", residentUserIds: ["c1", "c9"] }] });
    expect(idx.get("c1")?.identifier).toBe("A-1");
    expect(idx.get("c9")?.identifier).toBe("A-1");
  });
});
