// UI-SUPERADMIN (ui-superadmin.md §6): panel del superadmin con la API simulada. Reloj 28 dic 2026 10:00 CDMX.
// Empresas: Administra Sol (activa, 2 condominios, 1 administrador, 3 personal, 40 condóminos, 2 invitaciones
// pendientes), Grupo Lerma (activa, 0 condominios, sin administrador), Casa Norte (suspendida) y Vieja SA (archivada).
// El superadmin vive en la org de la plataforma (000…0), que nunca se cuenta ni se muestra.
// Capturas "después" con CAPTURE_DIR=<carpeta> (despues-*.png).
import { expect, test, type Page, type Route } from "@playwright/test";
import * as d from "../fixtures/data";
import { assertDodVisual, fixClock, login, mockApi, type ApiMap } from "../fixtures/harness";
import { staffApi } from "../fixtures/staff";

const NOW = "2026-12-28T16:00:00Z";
const PLATFORM = "000000000000000000000000";
const SOL = "000000000000000000000a11";
const LERMA = "000000000000000000000a12";
const NORTE = "000000000000000000000a13";
const VIEJA = "000000000000000000000a14";
const T = d.BOARD;
const A = d.BOARD2;

const tenants = [
  { id: SOL, name: "Administra Sol", slug: "administra-sol", email: "hola@sol.example.test", status: "ACTIVE", createdAt: "2026-10-01T16:00:00Z" },
  { id: LERMA, name: "Grupo Lerma", slug: "grupo-lerma", email: "contacto@lerma.example.test", status: "ACTIVE", createdAt: "2026-12-01T16:00:00Z" },
  { id: NORTE, name: "Casa Norte", slug: "casa-norte", email: "norte@example.test", status: "SUSPENDED", createdAt: "2026-11-01T16:00:00Z" },
  { id: VIEJA, name: "Vieja SA", slug: "vieja-sa", email: "vieja@example.test", status: "ARCHIVED", createdAt: "2025-01-01T16:00:00Z" },
];
const boardsOf: Record<string, { id: string; orgId: string; name: string; status: string; supervisorName?: string }[]> = {
  [SOL]: [
    { id: T, orgId: SOL, name: "Torres del Sol", status: "ACTIVE", supervisorName: "Ana López" },
    { id: A, orgId: SOL, name: "Arboledas", status: "ACTIVE" },
  ],
  [LERMA]: [],
  [NORTE]: [{ id: "000000000000000000000b13", orgId: NORTE, name: "Norte Uno", status: "ACTIVE" }],
};
const u = (id: string, fullName: string, orgId: string, role: string, accessState = "ACTIVE", status = "ACTIVE") =>
  ({ id, fullName, email: `${id}@example.test`, roles: [role], orgs: [{ orgId, role, status }], accessState });
const users = [
  { ...u("u-superadmin", "Soporte condomina", PLATFORM, "SUPERADMIN") },
  u("sol-admin", "Laura Méndez", SOL, "ADMINISTRADOR"),
  u("sol-sup", "Ana López", SOL, "SUPERVISOR", "INVITED"),
  u("sol-op1", "Pedro Ramírez", SOL, "OPERATIVO", "INVITE_EXPIRED"),
  u("sol-op2", "Mario Soto", SOL, "OPERATIVO"),
  ...Array.from({ length: 40 }, (_, i) => u(`sol-c${i + 1}`, `Condómino ${i + 1}`, SOL, "CONDOMINO")),
  u("norte-admin", "Rosa Díaz", NORTE, "ADMINISTRADOR"),
  u("lerma-ex", "Ex Administrador", LERMA, "ADMINISTRADOR", "ACTIVE", "ARCHIVED"),
];
const saMe = { id: "u-superadmin", email: "soporte@example.test", name: "Soporte condomina", roles: ["SUPERADMIN"], orgs: [{ orgId: PLATFORM, role: "SUPERADMIN" }], privacy: null };

type Req = { method: string; path: string; query: URLSearchParams; body: any };

async function openSa(page: Page, url: string, over: ApiMap = {}, opts: { orgId?: string; owner?: string } = {}) {
  await fixClock(page, NOW);
  await login(page, "SUPERADMIN");
  if (opts.orgId) {
    await page.addInitScript((v) => window.localStorage.setItem("condomina.superadmin.orgId", v), JSON.stringify({ orgId: opts.orgId, orgName: "", owner: opts.owner ?? "u-superadmin" }));
  }
  const reqs: Req[] = [];
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (!url.pathname.includes("/condos/api/")) return;
    let body: any = null;
    try { body = r.postDataJSON(); } catch { body = r.postData(); }
    reqs.push({ method: r.method(), path: url.pathname.replace(/^.*\/condos\/api/, ""), query: url.searchParams, body });
  });
  const base = staffApi("ADMINISTRADOR").map;
  const map: ApiMap = {
    ...base,
    "/auth/me": { body: saMe },
    "GET /tenant": { body: { content: tenants, totalElements: tenants.length } },
    "GET /tenant/*": (route: Route) => {
      const id = new URL(route.request().url()).pathname.split("/").pop();
      const t = tenants.find((x) => x.id === id && x.status !== "ARCHIVED");
      return t ? route.fulfill({ json: t }) : route.fulfill({ status: 404, json: { error: "not_found" } });
    },
    "GET /user/users": (route: Route) => {
      const org = new URL(route.request().url()).searchParams.get("orgId");
      return route.fulfill({ json: org ? users.filter((x) => x.orgs.some((o) => o.orgId === org)) : users });
    },
    "GET /board/boards": (route: Route) => {
      const q = new URL(route.request().url()).searchParams;
      const list = boardsOf[q.get("orgId") ?? ""] ?? [];
      const size = Number(q.get("size") ?? 20);
      return route.fulfill({ json: { content: list.slice(0, size), totalElements: list.length, last: true } });
    },
    "GET /billing/stats/summary": { body: d.billingSummary() },
    "GET /board/payment-info/recent-changes": { body: [] },
    "GET /board/reports": { body: { byBoard: [] } },
    "PATCH /tenant/*/status": { body: {} },
    "POST /tenant": { status: 201, body: { id: "000000000000000000000a15", name: "Nueva Admin", status: "ACTIVE" } },
    "POST /user/users": { body: { id: "new-admin", invite: { sent: true } } },
    "POST /auth/password/forgot": { status: 202, body: {} },
    ...over,
  };
  const api = await mockApi(page, map);
  await page.goto(url);
  return { reqs, ...api };
}

const mobile = (page: Page) => (page.viewportSize()?.width ?? 1366) < 768;
const ENUMS = /\b(ACTIVE|SUSPENDED|ARCHIVED|SUPERADMIN|ADMINISTRADOR|SUPERVISOR|OPERATIVO|CONDOMINO|INVITED|INVITE_EXPIRED)\b/;
const NO_INTERNALS = /\b[0-9a-f]{24}\b|tenant|slug|Panel Admin|Administración global|colonia|tablero/i;
async function noInternals(page: Page) {
  const text = await page.locator("body").innerText();
  expect(text).not.toMatch(ENUMS);
  expect(text).not.toMatch(NO_INTERNALS);
  expect(text.replace(/[\u00A9\u00AE\u2122]/g, "")).not.toMatch(/\p{Extended_Pictographic}/u);
  await expect(page.getByRole("button", { name: /^Eliminar/ })).toHaveCount(0);
}
async function capture(page: Page, name: string, project: string) {
  const dir = process.env.CAPTURE_DIR;
  if (!dir) return;
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${dir}/despues-${name}-${project === "mobile" ? "movil" : "desktop"}.png`, fullPage: true });
}
async function tenantMenu(page: Page, id: string) {
  if (mobile(page)) await page.getByTestId(`tenants-table-row-${id}`).click();
  else await page.getByTestId(`tenant-menu-${id}`).click();
  await expect(page.getByTestId("tenant-menu-sheet")).toBeVisible();
}
/** Cierra un Menu (popover u hoja) tocando fuera. */
async function closeMenu(page: Page, testId: string) {
  await page.mouse.click(5, 5);
  await expect(page.getByTestId(testId)).toHaveCount(0);
}
async function openSwitcher(page: Page) {
  if (mobile(page)) await page.getByTestId("topbar-menu").click();
  await page.getByTestId("org-switcher").click();
  await expect(page.getByTestId("org-switcher-sheet")).toBeVisible();
}
const gets = (reqs: Req[], path: string | RegExp) => reqs.filter((r) => r.method === "GET" && (typeof path === "string" ? r.path === path : path.test(r.path)));

test("1 · entrada: el SUPERADMIN aterriza en Inicio de la plataforma; /home ya no tiene «Administración global»", async ({ page }) => {
  await openSa(page, "/");
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByTestId("sa-home")).toBeVisible();
  await page.goto("/home");
  await page.waitForTimeout(1000);
  await expect(page.locator("body")).not.toContainText("Administración global");
});

test("2 · Inicio: peticiones exactas, KPIs y «Necesita atención» (sin contar al superadmin ni la plataforma)", async ({ page }, info) => {
  const a = await openSa(page, "/admin");
  await expect(page.getByTestId("sa-kpi-tenants")).toContainText("2");
  await expect(page.getByTestId("sa-kpi-boards")).toContainText("3");
  await expect(page.getByTestId("sa-kpi-people")).toContainText("45"); // 1+3+40 de Sol y 1 de Norte
  await expect(page.getByTestId("sa-kpi-tenants")).toContainText("1 suspendida");
  await expect(page.getByTestId("sa-kpi-no-admin")).toContainText("1");
  await expect(page.getByTestId("sa-kpi-people")).toContainText("2 con invitación pendiente");
  expect(await page.getByTestId("sa-kpi-no-admin").evaluate((el) => getComputedStyle(el).borderLeftColor)).not.toBe(
    await page.getByTestId("sa-kpi-boards").evaluate((el) => getComputedStyle(el).borderLeftColor));
  await expect(page.getByTestId("sa-attention")).toContainText("Grupo Lerma no tiene administrador");
  await expect(page.getByTestId("sa-attention")).toContainText("Administra Sol tiene 2 invitaciones pendientes");
  await expect(page.getByTestId("sa-attention")).toContainText("Casa Norte está suspendida");
  await page.waitForTimeout(500);
  const tenantGets = gets(a.reqs, "/tenant");
  expect(tenantGets).toHaveLength(1);
  expect(tenantGets[0].query.get("includeArchived")).toBe("true");
  const userGets = gets(a.reqs, "/user/users");
  expect(userGets).toHaveLength(1);
  expect(userGets[0].query.get("orgId")).toBeNull();
  const counts = gets(a.reqs, "/board/boards");
  expect(counts.map((r) => [r.query.get("orgId"), r.query.get("size")]).sort()).toEqual([[SOL, "1"], [LERMA, "1"], [NORTE, "1"]].sort());
  expect(a.reqs.some((r) => r.query.get("orgId") === PLATFORM)).toBe(false);
  await noInternals(page);
  await assertDodVisual(page);
  await capture(page, "inicio", info.project.name);
  if (mobile(page)) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    // 12: KPIs en 2×2
    const ys = await Promise.all(["sa-kpi-tenants", "sa-kpi-boards", "sa-kpi-people", "sa-kpi-no-admin"].map(async (id) => Math.round((await page.getByTestId(id).boundingBox())!.y)));
    expect(Math.abs(ys[0] - ys[1])).toBeLessThanOrEqual(1);
    expect(Math.abs(ys[2] - ys[3])).toBeLessThanOrEqual(1);
    expect(ys[2] - ys[0]).toBeGreaterThan(40);
    // SA-REV-03: el título de «Necesita atención» se lee completo; la acción es un icono con etiqueta accesible
    await expect(page.getByRole("button", { name: "Invitar administrador de Grupo Lerma" })).toBeVisible();
    const title = page.getByTestId(`sa-attention-no-admin-${LERMA}`).getByText("Grupo Lerma no tiene administrador");
    expect(await title.evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  }
});

test("SA-REV-06 · «invitaciones pendientes» abre Usuarios con ese filtro", async ({ page }) => {
  await openSa(page, "/admin");
  await page.getByTestId(`sa-attention-pending-${SOL}`).click();
  await expect(page).toHaveURL(new RegExp(`/users\\?.*orgId=${SOL}`));
  await expect(page.getByTestId("users-status-filter")).toContainText("Invitación pendiente");
  await expect(page.getByTestId("users")).toContainText("Quién trabaja en Administra Sol");
  await expect(page.getByTestId("users-table")).toContainText("Ana López");
  await expect(page.getByTestId("users-table")).not.toContainText("Mario Soto");
});

test("2 · Inicio D-6: error de empresas, fallo parcial con «—» y vacío", async ({ page }) => {
  await openSa(page, "/admin", { "GET /tenant": { status: 500, body: { message: "boom" } } });
  await expect(page.getByTestId("sa-home-error")).toContainText("No pudimos cargar las empresas.");
  await expect(page.locator("body")).not.toContainText("boom");

  await page.unrouteAll({ behavior: "ignoreErrors" });
  await openSa(page, "/admin", { "GET /user/users": { status: 500, body: {} } });
  await expect(page.getByTestId("sa-home-partial-error")).toContainText("No pudimos cargar las personas.");
  await expect(page.getByTestId("sa-kpi-people")).toContainText("—");
  await expect(page.getByTestId("sa-kpi-tenants")).toContainText("2");

  await page.unrouteAll({ behavior: "ignoreErrors" });
  await openSa(page, "/admin", { "GET /tenant": { body: { content: [] } } });
  await expect(page.getByTestId("sa-home-empty")).toContainText("Aún no hay empresas");
});

test("3, 4 · Empresas: pestañas, búsqueda y filtro locales, sin internos; menú y DoD visual", async ({ page }, info) => {
  const a = await openSa(page, "/admin/tenants");
  await expect(page.getByTestId("tenants-tab-active")).toContainText("Activas (2)");
  await expect(page.getByTestId("tenants-tab-suspended")).toContainText("Suspendidas (1)");
  await expect(page.getByTestId("tenants-tab-archived")).toContainText("Archivadas (1)");
  await expect(page.getByTestId("tenants-table")).toContainText("Administra Sol");
  if (!mobile(page)) {
    await expect(page.getByTestId("tenants-table")).toContainText("3 personal · 40 condóminos");
    await expect(page.getByTestId("tenants-table")).toContainText("2 invitaciones pendientes");
    await expect(page.getByTestId(`tenant-no-admin-${LERMA}`)).toContainText("Sin administrador");
  }
  await noInternals(page);
  await assertDodVisual(page);
  await capture(page, "empresas", info.project.name);
  if (mobile(page)) expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.waitForTimeout(300);
  const before = a.reqs.length;
  await page.getByTestId("tenants-search").fill("lerma");
  await expect(page.getByTestId(`tenants-table-row-${LERMA}`)).toBeVisible();
  await expect(page.getByTestId(`tenants-table-row-${SOL}`)).toHaveCount(0);
  await page.getByTestId("tenants-search").fill("");
  await page.getByTestId("tenants-no-admin").click();
  await expect(page.getByTestId(`tenants-table-row-${LERMA}`)).toBeVisible();
  await expect(page.getByTestId(`tenants-table-row-${SOL}`)).toHaveCount(0);
  await page.getByTestId("tenants-no-admin").click();
  await page.getByTestId("tenants-search").fill("zzz");
  await expect(page.getByTestId("tenants-empty-search")).toContainText("Ninguna empresa coincide con “zzz”.");
  await page.getByTestId("tenants-search").fill("");
  await page.getByTestId("tenants-tab-archived").click();
  await expect(page.getByTestId(`tenants-table-row-${VIEJA}`)).toBeVisible();
  await page.getByTestId("tenants-tab-active").click();
  expect(a.reqs.length, "buscar, filtrar y cambiar de pestaña no hacen peticiones").toBe(before);

  // menú de una activa
  await tenantMenu(page, SOL);
  for (const k of ["go-home", "go-boards", "go-users", "go-reports", "invite-admin", "edit", "suspend", "archive"]) {
    await expect(page.getByTestId(`tenant-${k}-${SOL}`)).toBeVisible();
  }
  await noInternals(page);
  await assertDodVisual(page);
  await capture(page, "empresas-menu", info.project.name);
});

test("5 · crear empresa: duplicado bloqueado, slug derivado y primer administrador invitado sin contraseña", async ({ page }, info) => {
  const a = await openSa(page, "/admin/tenants");
  await page.getByTestId("tenants-create").click();
  await expect(page.getByTestId("tenant-form")).toBeVisible();
  await page.getByTestId("tenant-form-name").fill("administra sol");
  await page.getByTestId("tenant-form-email").click();
  await expect(page.getByTestId("tenant-form")).toContainText("Ya existe una empresa con este nombre.");
  await page.getByTestId("tenant-form-submit").click({ force: true });
  expect(a.reqs.filter((r) => r.method === "POST")).toHaveLength(0);
  await noInternals(page);
  await assertDodVisual(page);
  await capture(page, "empresa-form", info.project.name);

  await page.getByTestId("tenant-form-name").fill("Administración Norte, S.A.");
  await page.getByTestId("tenant-form-email").fill("Contacto@Norte.example.test");
  await expect(page.getByTestId("tenant-form-slug")).toHaveValue("administracion-norte-s-a");
  await page.getByTestId("tenant-form-submit").click();
  await expect(page.getByTestId("tenant-created")).toContainText("Administración Norte, S.A. ya está en condomina");
  const post = a.reqs.filter((r) => r.method === "POST" && r.path === "/tenant");
  expect(post).toHaveLength(1);
  expect(post[0].body).toEqual({ name: "Administración Norte, S.A.", slug: "administracion-norte-s-a", email: "contacto@norte.example.test" });
  await expect(page.getByTestId("toast").first()).toContainText("Empresa creada");

  await page.getByTestId("tenant-created-invite").click();
  await expect(page.getByTestId("users-invite-dialog")).toBeVisible();
  await expect(page.getByTestId("users-invite-email")).toHaveValue("contacto@norte.example.test");
  await expect(page.getByTestId("users-invite-role")).toHaveValue("Administrador");
  await expect(page.getByTestId("users-invite-dialog")).not.toContainText("Contraseña temporal");
  await expect(page.getByTestId("users-invite-password")).toHaveCount(0);
  await page.getByTestId("users-invite-name").fill("Julia Campos");
  await page.getByTestId("users-invite-submit").click();
  await expect(page.getByTestId("toast").last()).toContainText("Invitación enviada a contacto@norte.example.test");
  const invites = a.reqs.filter((r) => r.method === "POST" && r.path === "/user/users");
  expect(invites).toHaveLength(1);
  expect(invites[0].body).toMatchObject({ role: "ADMINISTRADOR", sendInvite: true, provisionAccount: true, orgId: "000000000000000000000a15" });
  expect(invites[0].body).not.toHaveProperty("tempPassword");
});

test("6 · suspender y archivar con confirmación honesta (SA-D4), nunca DELETE", async ({ page }, info) => {
  const a = await openSa(page, "/admin/tenants");
  await tenantMenu(page, SOL);
  // SA-REV-04 (SA-D4): hasta SA-BE-1 la acción dice lo que hace de verdad
  await expect(page.getByTestId(`tenant-suspend-${SOL}`)).toContainText("Marcar como suspendida (no bloquea el acceso)");
  await expect(page.getByTestId(`tenant-archive-${SOL}`)).toContainText("Marcar como archivada (no bloquea el acceso)");
  await expect(page.getByTestId("tenant-menu-sheet").getByText(/^Suspender$|^Archivar$/)).toHaveCount(0);
  await page.getByTestId(`tenant-suspend-${SOL}`).click();
  await expect(page.getByTestId("tenant-suspend-dialog")).toContainText("¿Marcar Administra Sol como suspendida?");
  await expect(page.getByTestId("tenant-suspend-confirm")).toContainText("Marcar como suspendida");
  await expect(page.getByTestId("tenant-suspend-dialog")).toContainText("Por ahora esto no bloquea el acceso de su personal ni de sus condóminos.");
  await assertDodVisual(page);
  await capture(page, "empresa-suspender", info.project.name);
  await page.getByTestId("tenant-suspend-cancel").click();
  expect(a.reqs.filter((r) => r.method !== "GET")).toHaveLength(0);

  await tenantMenu(page, SOL);
  await page.getByTestId(`tenant-suspend-${SOL}`).click();
  await page.getByTestId("tenant-suspend-confirm").click();
  await expect(page.getByTestId("toast").first()).toContainText("Empresa marcada como suspendida");
  const patches = () => a.reqs.filter((r) => r.method === "PATCH");
  expect(patches().map((r) => [r.path, r.query.get("status")])).toEqual([[`/tenant/${SOL}/status`, "SUSPENDED"]]);

  await tenantMenu(page, LERMA);
  await page.getByTestId(`tenant-archive-${LERMA}`).click();
  await expect(page.getByTestId("tenant-archive-dialog")).toContainText("¿Marcar Grupo Lerma como archivada?");
  await expect(page.getByTestId("tenant-archive-dialog")).toContainText("Sus condominios, cobranza y personas no se borran");
  await expect(page.getByTestId("tenant-archive-dialog")).toContainText("Por ahora esto no bloquea el acceso");
  await noInternals(page);
  await assertDodVisual(page);
  await page.getByTestId("tenant-archive-confirm").click();
  await expect(page.getByTestId("toast").last()).toContainText("Empresa marcada como archivada");
  expect(patches().map((r) => [r.path, r.query.get("status")])[1]).toEqual([`/tenant/${LERMA}/status`, "ARCHIVED"]);
  expect(a.reqs.filter((r) => r.method === "DELETE")).toHaveLength(0);
  expect(gets(a.reqs, "/tenant").length, "tras cada cambio se vuelve a pedir solo /tenant").toBe(3);
});

test("7 · empresa activa: entrar, migas, recargar, condominio y cambiar desde el selector", async ({ page }) => {
  const a = await openSa(page, "/admin/tenants");
  await expect(page.getByTestId("tenants-table")).toBeVisible();
  await page.waitForTimeout(500);
  const from = a.reqs.length;
  if (mobile(page)) { await tenantMenu(page, SOL); await page.getByTestId(`tenant-go-home-${SOL}`).click(); }
  else await page.getByTestId(`tenant-open-${SOL}`).click();
  await expect(page.getByTestId("company-home")).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`orgId=${SOL}`));
  await expect(page.getByTestId("company-home")).toContainText("Empresas");
  await expect(page.getByTestId("company-home")).toContainText("Administra Sol");
  await expect(page.getByTestId("boards-table")).toContainText("Torres del Sol");
  const companyReqs = a.reqs.slice(from).filter((r) => /^\/(billing|board|user)\//.test(r.path));
  expect(companyReqs.length).toBeGreaterThan(0);
  for (const r of companyReqs) {
    if (r.query.has("orgId")) expect(r.query.get("orgId"), `${r.path}`).toBe(SOL);
  }
  expect(a.reqs.some((r) => r.query.get("orgId") === PLATFORM)).toBe(false);

  // recargar conserva la empresa
  await page.reload();
  await expect(page.getByTestId("company-home")).toContainText("Administra Sol");
  // Condominios desde el menú
  if (mobile(page)) await page.getByTestId("topbar-menu").click();
  await page.getByTestId("nav-item-boards").click();
  await expect(page.getByTestId("boards")).toContainText("Administra Sol");
  await expect(page.getByTestId("boards-table")).toContainText("Arboledas");

  // pantalla de un condominio: migas completas
  await page.goto(`/board-units?boardId=${T}&orgId=${SOL}&boardName=${encodeURIComponent("Torres del Sol")}`);
  const crumbs = page.getByRole("navigation", { name: "Migas de pan" }).first();
  await expect(crumbs).toContainText("Empresas");
  await expect(crumbs).toContainText("Administra Sol");
  await expect(crumbs).toContainText("Condominios");
  await expect(crumbs).toContainText("Torres del Sol");

  // cambiar a Grupo Lerma desde el selector → Condominios de Lerma
  await openSwitcher(page);
  await expect(page.getByTestId("org-switcher-sheet")).toContainText("Casa Norte");
  await expect(page.getByTestId("org-switcher-sheet")).toContainText("Suspendida");
  await expect(page.getByTestId("org-switcher-sheet")).not.toContainText("Vieja SA");
  await assertDodVisual(page);
  await page.getByTestId(`org-switcher-item-${LERMA}`).click();
  await expect(page).toHaveURL(new RegExp(`/boards\\?orgId=${LERMA}`));
  await expect(page.getByTestId("toast").last()).toContainText("Ahora ves Grupo Lerma");
  await expect(page.getByTestId("boards")).toContainText("Grupo Lerma");
});

test("8 · sin empresa guardada: «Elige una empresa» y 0 peticiones de la empresa", async ({ page }) => {
  const a = await openSa(page, "/boards");
  await expect(page.getByTestId("sa-no-org")).toContainText("Elige una empresa");
  await page.waitForTimeout(800);
  expect(a.reqs.filter((r) => /^\/(board|billing|user)\//.test(r.path))).toEqual([]);
  await page.getByTestId("sa-no-org").getByRole("button", { name: "Ir a Empresas" }).click();
  await expect(page.getByTestId("tenants")).toBeVisible();
});

test("8 · empresa de la URL que no existe: «No encontramos esa empresa» y se olvida", async ({ page }) => {
  await openSa(page, `/boards?orgId=${VIEJA}`);
  await expect(page.getByTestId("sa-no-org")).toContainText("No encontramos esa empresa");
});

/** Texto del selector de empresa (en móvil vive en el cajón: se abre y se cierra). */
async function expectSwitcher(page: Page, text: string) {
  if (mobile(page)) await page.getByTestId("topbar-menu").click();
  await expect(page.getByTestId("org-switcher")).toContainText(text);
  if (mobile(page)) await page.keyboard.press("Escape");
}

test("SA-REV-01 · cobranza, reportes y datos de pago por URL directa: selector y migas dicen la empresa de la URL", async ({ page }) => {
  // Guardada: Grupo Lerma. La URL manda: Administra Sol.
  const a = await openSa(page, `/board-billing?boardId=${T}&orgId=${SOL}&boardName=${encodeURIComponent("Torres del Sol")}`, {}, { orgId: LERMA });
  const crumbs = () => page.getByRole("navigation", { name: "Migas de pan" }).first();
  await expect(page.getByTestId("board-billing")).toBeVisible();
  await expect(crumbs()).toContainText("Empresas");
  await expect(crumbs()).toContainText("Administra Sol");
  await expect(crumbs()).toContainText("Cobranza");
  await expectSwitcher(page, "Administra Sol");
  await page.waitForTimeout(500);
  const billing = a.reqs.filter((r) => r.path.startsWith("/billing/") && r.query.has("orgId"));
  expect(billing.length).toBeGreaterThan(0);
  for (const r of billing) expect(r.query.get("orgId"), r.path).toBe(SOL);
  expect(a.reqs.some((r) => r.query.get("orgId") === LERMA || r.query.get("orgId") === PLATFORM)).toBe(false);

  for (const [path, title] of [["board-report", "Reporte de trabajo"], ["board-finance-report", "Reporte financiero"], ["board-payment-info", "Datos de pago"]]) {
    await page.goto(`/${path}?boardId=${T}&orgId=${SOL}&boardName=${encodeURIComponent("Torres del Sol")}`);
    await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
    await expect(crumbs(), path).toContainText("Empresas");
    await expect(crumbs(), path).toContainText("Administra Sol");
  }
  await expectSwitcher(page, "Administra Sol");
});

test("SA-REV-01, 05 · sin empresa: cobranza y tareas piden elegir una y no piden nada", async ({ page }) => {
  const a = await openSa(page, `/board-billing?boardId=${T}&boardName=Torres`);
  await expect(page.getByTestId("sa-no-org")).toContainText("Elige una empresa");
  await page.goto(`/board-tasks?boardId=${T}&boardName=Torres`);
  await expect(page.getByTestId("sa-no-org")).toContainText("Elige una empresa");
  await page.waitForTimeout(800);
  expect(a.reqs.filter((r) => /^\/(board|billing|user)\//.test(r.path))).toEqual([]);
});

test("SA-REV-02 · cerrar sesión olvida la empresa y la lista; otra cuenta no hereda la empresa guardada", async ({ page }) => {
  let who = saMe;
  const a = await openSa(page, `/boards?orgId=${SOL}`, {
    "/auth/me": (route: Route) => route.fulfill({ json: who }),
    "POST /auth/login": { body: { token: d.testJwt("u-otro-superadmin"), orgId: PLATFORM, roles: ["SUPERADMIN"] } },
  });
  await expect(page.getByTestId("boards")).toContainText("Administra Sol");
  expect(await page.evaluate(() => localStorage.getItem("condomina.superadmin.orgId"))).toContain(SOL);
  if (mobile(page)) await page.getByTestId("account-menu-button").click();
  await page.getByTestId("logout-button").click();
  await page.getByTestId("logout-confirm").click();
  await expect(page).toHaveURL(/\/login/);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("condomina.superadmin.orgId"))).toBeNull();

  // Otra cuenta en la misma pestaña (sin recargar): sin empresa activa y la lista de empresas se vuelve a pedir.
  who = { ...saMe, id: "u-otro-superadmin", email: "otro@example.test", name: "Otro soporte" };
  const tenantGetsBefore = gets(a.reqs, "/tenant").length;
  await page.getByTestId("login-email").fill("otro@example.test");
  await page.getByTestId("login-password").fill("x".repeat(12));
  await page.getByTestId("login-submit").click();
  await expect(page.getByTestId("sa-home")).toBeVisible();
  await expect.poll(() => gets(a.reqs, "/tenant").length).toBeGreaterThan(tenantGetsBefore);
  await expectSwitcher(page, "Elegir empresa");
});

test("SA-REV-02 · la empresa guardada por otra cuenta se descarta al entrar", async ({ page }) => {
  await openSa(page, "/boards", {}, { orgId: SOL, owner: "u-otro-superadmin" });
  await expect(page.getByTestId("sa-no-org")).toContainText("Elige una empresa");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("condomina.superadmin.orgId"))).toBeNull();
});

test("9 · redirecciones de las rutas viejas conservan los parámetros y fijan la empresa", async ({ page }) => {
  await openSa(page, `/admin/boards?orgId=${SOL}`);
  await expect(page).toHaveURL(new RegExp(`/boards\\?orgId=${SOL}`));
  await expect(page.getByTestId("boards")).toContainText("Administra Sol");
  await page.goto(`/admin/board-units?boardId=${T}&orgId=${SOL}&boardName=Torres`);
  await expect(page).toHaveURL(/\/board-units\?/);
  const url = new URL(page.url());
  expect([url.pathname, url.searchParams.get("boardId"), url.searchParams.get("orgId"), url.searchParams.get("boardName")]).toEqual(["/board-units", T, SOL, "Torres"]);
  await page.goto(`/admin/users`);
  await expect(page).toHaveURL(/\/users/);
  await expect(page.getByTestId("users")).toContainText("Administra Sol");
});

test("10 · ARQ-77: Usuarios del superadmin sin contraseñas ajenas; enlace para restablecer", async ({ page }, info) => {
  const a = await openSa(page, `/users?orgId=${SOL}`);
  await expect(page.getByTestId("users-table")).toContainText("Laura Méndez");
  await noInternals(page);
  await assertDodVisual(page);
  await capture(page, "usuarios", info.project.name);
  const openMenu = async (id: string) => {
    if (mobile(page)) await page.getByTestId(`users-table-row-${id}`).click();
    else await page.getByTestId(`user-menu-${id}`).click();
  };
  // invitación pendiente → no hay enlace
  await openMenu("sol-sup");
  await expect(page.getByTestId("user-menu-sheet")).toBeVisible();
  await expect(page.getByTestId("user-reset-link-sol-sup")).toHaveCount(0);
  await closeMenu(page, "user-menu-sheet");
  // editar: sin campo de contraseña
  await openMenu("sol-admin");
  await page.getByTestId("user-edit-sol-admin").click();
  await expect(page.getByTestId("user-edit-dialog")).toBeVisible();
  await expect(page.getByTestId("user-edit-reset-password")).toHaveCount(0);
  await expect(page.getByTestId("user-edit-password")).toHaveCount(0);
  await page.getByTestId("user-edit-cancel").click();
  // enlace
  await openMenu("sol-admin");
  await page.getByTestId("user-reset-link-sol-admin").click();
  await expect(page.getByTestId("toast").last()).toContainText("Si sol-admin@example.test tiene una cuenta activa, le llegará un enlace");
  const forgot = a.reqs.filter((r) => r.method === "POST" && r.path === "/auth/password/forgot");
  expect(forgot.map((r) => r.body)).toEqual([{ email: "sol-admin@example.test" }]);
  // invitar: sin contraseña temporal
  await page.getByTestId("users-invite").click();
  await expect(page.getByTestId("users-invite-dialog")).not.toContainText("Contraseña temporal");
  await expect(page.getByTestId("users-invite-password")).toHaveCount(0);
  expect(a.reqs.some((r) => r.method === "PATCH" && /^\/auth\/users\/.*\/password$/.test(r.path))).toBe(false);
});

test("10 · 429 del enlace: Toast de espera", async ({ page }) => {
  await openSa(page, `/users?orgId=${SOL}`, { "POST /auth/password/forgot": { status: 429, body: {} } });
  if (mobile(page)) await page.getByTestId("users-table-row-sol-admin").click();
  else await page.getByTestId("user-menu-sol-admin").click();
  await page.getByTestId("user-reset-link-sol-admin").click();
  await expect(page.getByTestId("toast").last()).toContainText("Ya enviamos varios enlaces a esta persona. Espera unos minutos.");
});

test("11 · sin cambios para la empresa: el ADMINISTRADOR no ve selector, migas de Empresas ni el enlace; ignora ?orgId=", async ({ page }) => {
  await fixClock(page, NOW);
  await login(page, "ADMINISTRADOR");
  const reqs: string[] = [];
  page.on("request", (r) => { if (r.url().includes("/condos/api/")) reqs.push(r.url()); });
  const a = staffApi("ADMINISTRADOR");
  await mockApi(page, { ...a.map, "GET /billing/stats/summary": { body: d.billingSummary() }, "GET /board/payment-info/recent-changes": { body: [] },
    "GET /board/reports": { body: { byBoard: [] } } });
  await page.goto(`/boards?orgId=${LERMA}`);
  await expect(page.getByTestId("boards-table")).toContainText("Torres del Sol");
  await expect(page.getByTestId("org-switcher")).toHaveCount(0);
  if (mobile(page)) await page.getByTestId("topbar-menu").click();
  await expect(page.getByTestId("nav-item-tenants")).toHaveCount(0);
  await expect(page.getByTestId("nav-item-tasks")).toHaveCount(1); // "Mis tareas" sigue en COMPANY_NAV
  await expect(page.getByTestId("org-switcher")).toHaveCount(0);
  expect(reqs.some((x) => x.includes(LERMA))).toBe(false);
  expect(reqs.some((x) => x.includes(`orgId=${d.ORG}`))).toBe(true);
  await page.goto("/users");
  await page.getByTestId("users-table").waitFor();
  await expect(page.getByRole("navigation", { name: "Migas de pan" })).toHaveCount(0);
  if (mobile(page)) {
    await page.getByTestId("users-table-row-u-supervisor").click();
  } else await page.getByTestId("user-menu-u-supervisor").click();
  await expect(page.getByTestId("user-menu-sheet")).toBeVisible();
  await expect(page.getByTestId("user-reset-link-u-supervisor")).toHaveCount(0);
});

test("12, 13 · móvil: la fila abre la hoja y el selector vive en el cajón (DoD visual)", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "criterio de móvil");
  await openSa(page, "/admin/tenants");
  await page.getByTestId(`tenants-table-row-${SOL}`).click();
  await expect(page.getByTestId("tenant-menu-sheet")).toBeVisible();
  await closeMenu(page, "tenant-menu-sheet");
  await openSwitcher(page);
  await assertDodVisual(page);
  await expect(page.getByTestId(`org-switcher-item-${SOL}`)).toBeVisible();
});
