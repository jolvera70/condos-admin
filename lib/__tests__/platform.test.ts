/** UI-SUPERADMIN (§6.15): unión de empresas, slug, búsqueda, orden, KPIs y empresa activa. */
import {
  attentionItems, boardCountTargets, joinTenants, mapLimit, matchesTenant, platformKpis, slugify, sortTenants, tenantFormProblems,
  tenantNameTaken, toTenants, BOARD_COUNT_LIMIT,
} from "../platform";
import { PLATFORM_ORG_ID, isSelectableOrgId, isSuperadmin, pickActiveOrgId, switchTarget } from "../activeOrg";

const SOL = "000000000000000000000a01";
const LERMA = "000000000000000000000a02";
const NORTE = "000000000000000000000a03";
const VIEJA = "000000000000000000000a04";

const tenants = toTenants({ content: [
  { id: SOL, name: "Administra Sol", email: "hola@sol.mx", status: "ACTIVE", createdAt: "2026-10-01T00:00:00Z" },
  { id: LERMA, name: "Grupo Lerma", email: "contacto@lerma.mx", status: "ACTIVE", createdAt: "2026-12-01T00:00:00Z" },
  { id: NORTE, name: "Casa Norte", status: "SUSPENDED", createdAt: "2026-11-01T00:00:00Z" },
  { id: VIEJA, name: "Vieja SA", status: "ARCHIVED" },
  { id: PLATFORM_ORG_ID, name: "Plataforma", status: "ACTIVE" },
] });

const u = (id: string, orgId: string, role: string, status = "ACTIVE", accessState: string | null = "ACTIVE") =>
  ({ id, email: `${id}@x.test`, orgs: [{ orgId, role, status }], accessState });
const users = [
  u("sa", PLATFORM_ORG_ID, "SUPERADMIN"),
  u("a1", SOL, "ADMINISTRADOR"),
  u("s1", SOL, "SUPERVISOR", "ACTIVE", "INVITED"),
  u("o1", SOL, "OPERATIVO", "ACTIVE", "INVITE_EXPIRED"),
  u("o2", SOL, "OPERATIVO", "SUSPENDED"),
  u("c1", SOL, "CONDOMINO"),
  u("c2", NORTE, "CONDOMINO"),
  u("ax", LERMA, "ADMINISTRADOR", "ARCHIVED"),
];

describe("joinTenants", () => {
  it("cuenta por rol solo accesos activos y nunca la plataforma", () => {
    const rows = joinTenants(tenants, users, { [SOL]: 2, [LERMA]: 0, [NORTE]: 1 });
    expect(rows.map((r) => r.id)).toEqual([SOL, LERMA, NORTE, VIEJA]);
    const sol = rows[0];
    expect([sol.boards, sol.admins, sol.staff, sol.residents, sol.people, sol.pendingInvites]).toEqual([2, 1, 2, 1, 4, 2]);
    const lerma = rows[1];
    expect([lerma.admins, lerma.people]).toEqual([0, 0]); // el administrador desactivado no cuenta
    expect(rows[3].boards).toBeNull(); // archivada: no se le piden condominios
  });
  it("una fuente que falta deja sus columnas en null («—»)", () => {
    const rows = joinTenants(tenants, null, null);
    expect(rows[0]).toMatchObject({ boards: null, admins: null, people: null, pendingInvites: null });
    expect(platformKpis(rows)).toMatchObject({ active: 2, suspended: 1, boards: null, people: null, noAdmin: null });
  });
  it("KPIs y «Necesita atención»", () => {
    const rows = joinTenants(tenants, users, { [SOL]: 2, [LERMA]: 0, [NORTE]: 1 });
    expect(platformKpis(rows)).toEqual({ active: 2, suspended: 1, archived: 1, boards: 3, boardTenants: 3, people: 5, pending: 2, noAdmin: 1 });
    expect(attentionItems(rows).map((a) => `${a.kind}:${a.tenant.name}`)).toEqual(["no-admin:Grupo Lerma", "pending:Administra Sol", "suspended:Casa Norte"]);
  });
  it("solo activas y suspendidas reciben conteo de condominios, con tope", () => {
    expect(boardCountTargets(tenants)).toEqual([SOL, LERMA, NORTE]);
    const many = Array.from({ length: 60 }, (_, i) => ({ id: String(i).padStart(24, "1"), status: "ACTIVE" }));
    expect(boardCountTargets(many)).toHaveLength(BOARD_COUNT_LIMIT);
  });
});

describe("slug, búsqueda, orden y formulario", () => {
  it("slugify", () => {
    expect(slugify("Administración Sol, S.A.")).toBe("administracion-sol-s-a");
    expect(slugify("  Ñandú   Grupo!! ")).toBe("nandu-grupo");
    expect(slugify("x".repeat(60))).toHaveLength(40);
  });
  it("búsqueda sin acentos por nombre o correo", () => {
    const rows = joinTenants(tenants, users, null);
    expect(rows.filter((t) => matchesTenant(t, "LERMA")).map((t) => t.name)).toEqual(["Grupo Lerma"]);
    expect(rows.filter((t) => matchesTenant(t, "hola@sol")).map((t) => t.name)).toEqual(["Administra Sol"]);
    expect(matchesTenant({ name: "Administración Ñuñoa", email: "" }, "administracion nunoa")).toBe(true);
  });
  it("orden", () => {
    const rows = joinTenants(tenants, users, { [SOL]: 2, [LERMA]: 0, [NORTE]: 5 });
    expect(sortTenants(rows, "name").map((t) => t.name)).toEqual(["Administra Sol", "Casa Norte", "Grupo Lerma", "Vieja SA"]);
    expect(sortTenants(rows, "boards").map((t) => t.name)).toEqual(["Casa Norte", "Administra Sol", "Grupo Lerma", "Vieja SA"]);
    expect(sortTenants(rows, "recent")[0].name).toBe("Grupo Lerma");
  });
  it("nombre duplicado y validaciones", () => {
    const list = [{ id: SOL, name: "Administra Sol" }];
    expect(tenantNameTaken("administra  sól", list)).toBe(true);
    expect(tenantNameTaken("Administra Sol", list, SOL)).toBe(false);
    const p = tenantFormProblems({ name: "administra sol", email: "x", phone: "", address: "", slug: "A" }, list, { creating: true });
    expect(p).toMatchObject({ name: "Ya existe una empresa con este nombre.", slug: "Solo minúsculas, números y guiones (3 a 40)." });
    expect(p.email).toMatch(/correo válido/);
    expect(tenantFormProblems({ name: "Nueva", email: "a@b.mx", phone: "", address: "", slug: "" }, list, { creating: false }))
      .toEqual({ name: null, email: null, phone: null, address: null, slug: null });
  });
});

describe("mapLimit", () => {
  it("respeta la concurrencia y separa los fallos", async () => {
    let live = 0; let peak = 0;
    const r = await mapLimit([1, 2, 3, 4, 5, 6], 4, async (n) => {
      live++; peak = Math.max(peak, live);
      await new Promise((res) => setTimeout(res, 5));
      live--;
      if (n === 3) throw new Error("x");
      return n * 2;
    });
    expect(peak).toBeLessThanOrEqual(4);
    expect(r.failed).toEqual([3]);
    expect(r.ok.get(6)).toBe(12);
  });
});

describe("empresa activa (lib/activeOrg)", () => {
  const sa = { roles: ["SUPERADMIN"], orgs: [{ orgId: PLATFORM_ORG_ID, role: "SUPERADMIN" }] };
  const admin = { roles: ["ADMINISTRADOR"], orgs: [{ orgId: SOL, role: "ADMINISTRADOR" }] };
  it("URL > store para el superadmin", () => {
    expect(pickActiveOrgId({ superadmin: true, sessionOrg: PLATFORM_ORG_ID, param: LERMA, stored: SOL })).toBe(LERMA);
    expect(pickActiveOrgId({ superadmin: true, sessionOrg: PLATFORM_ORG_ID, param: undefined, stored: SOL })).toBe(SOL);
    expect(pickActiveOrgId({ superadmin: true, sessionOrg: PLATFORM_ORG_ID, param: [LERMA], stored: SOL })).toBe(LERMA);
  });
  it("rechaza la plataforma y lo que no es un id de 24 hex", () => {
    expect(isSelectableOrgId(PLATFORM_ORG_ID)).toBe(false);
    expect(isSelectableOrgId("abc")).toBe(false);
    expect(isSelectableOrgId(`${SOL}0`)).toBe(false);
    expect(pickActiveOrgId({ superadmin: true, sessionOrg: PLATFORM_ORG_ID, param: PLATFORM_ORG_ID, stored: "zzz" })).toBe("");
    expect(pickActiveOrgId({ superadmin: true, sessionOrg: PLATFORM_ORG_ID, param: "x", stored: SOL })).toBe(SOL);
  });
  it("cualquier otro rol usa siempre la org de su sesión", () => {
    expect(isSuperadmin(sa)).toBe(true);
    expect(isSuperadmin(admin)).toBe(false);
    expect(pickActiveOrgId({ superadmin: false, sessionOrg: SOL, param: LERMA, stored: LERMA })).toBe(SOL);
  });
  it("el selector lleva a la misma sección (desde un condominio, a Condominios)", () => {
    expect(switchTarget("/board-units")).toBe("/(company)/boards");
    expect(switchTarget("/users")).toBe("/(company)/users");
    expect(switchTarget("/")).toBe("/(company)");
    expect(switchTarget("/admin/tenants")).toBeNull();
  });
});
