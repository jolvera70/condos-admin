// UI-USUARIOS (condominios-ui.md §B6): pantalla Usuarios con la API simulada. Reloj 18 dic 2026 10:42 CDMX.
// Personal: la sesión (ADMIN), Laura (ADMINISTRADOR), Ana (SUPERVISOR de Torres), Pedro (OPERATIVO) y Mario
// (OPERATIVO suspendido). Condóminos: Sofía (Torres · Torre A-302), Raúl (sin unidad) y Elena (desactivada).
// Capturas "después" con CAPTURE_DIR=<carpeta>.
import { expect, test, type Page, type Route } from "@playwright/test";
import * as d from "../fixtures/data";
import { assertDodVisual, fixClock, login, mockApi, type ApiMap } from "../fixtures/harness";

const T = d.BOARD;
const A = d.BOARD2;
const person = (id: string, fullName: string, role: string, status = "ACTIVE", email?: string) =>
  ({ id, fullName, email: email ?? `${fullName.split(" ")[0].toLowerCase()}@example.test`, roles: [role], orgs: [{ orgId: d.ORG, role, status }] });

function peopleFor(role: d.Role) {
  const self = role === "SUPERVISOR"
    ? []
    : [person(`u-${role.toLowerCase()}`, "Ana Ruiz", role, "ACTIVE", `${role.toLowerCase()}@example.test`)];
  return [
    ...self,
    // roles[0] engañoso: la pantalla debe usar la asignación de la org
    { ...person("u1", "Laura Méndez", "ADMINISTRADOR"), roles: ["SUPERVISOR"] },
    person("u-supervisor", "Ana López", "SUPERVISOR"),
    person("u3", "Pedro Ramírez", "OPERATIVO"),
    person("u4", "Mario Soto", "OPERATIVO", "SUSPENDED"),
    person("c1", "Sofía Núñez", "CONDOMINO"),
    person("c2", "Raúl Gómez", "CONDOMINO"),
    person("c3", "Elena Ríos", "CONDOMINO", "ARCHIVED"),
  ];
}
const boardList = [
  { id: T, orgId: d.ORG, name: "Torres del Sol", status: "ACTIVE", supervisorUserId: "u-supervisor", supervisorName: "Ana López" },
  { id: A, orgId: d.ORG, name: "Arboledas", status: "ACTIVE" },
];

function api(over: ApiMap = {}, role: d.Role = "ADMINISTRADOR") {
  const calls: { method: string; path: string; body: any }[] = [];
  const record = (status = 200, json: unknown = {}) => (route: Route) => {
    const r = route.request();
    calls.push({ method: r.method(), path: new URL(r.url()).pathname.replace(/^.*\/condos\/api/, ""), body: r.postDataJSON?.() ?? null });
    return route.fulfill({ status, json });
  };
  const map: ApiMap = {
    "/auth/me": { body: role === "SUPERVISOR" ? { ...d.me(role, "Ana López"), id: "u-supervisor" } : d.me(role, "Ana Ruiz") },
    "GET /user/users": { body: peopleFor(role) },
    "GET /board/boards": { body: { content: boardList } },
    [`GET /board/boards/${T}/units`]: { body: { content: [{ id: "un1", identifier: "Torre A-302", residentUserId: "c1" }, { id: "un2", identifier: "Torre B-101" }] } },
    [`GET /board/boards/${A}/units`]: { body: { content: [] } },
    "POST /user/users": record(200, { id: "u-new", invite: { sent: true } }),
    "POST /user/users/*/invite": record(202, { sent: true }),
    "PUT /user/users/*": record(200, {}),
    "PATCH /user/users/*/orgs/*/role": record(200, {}),
    "PATCH /user/users/*/orgs/*/status": record(200, {}),
    "DELETE /user/users/*": record(204, {}),
    "PATCH /auth/users/*/email": record(204, {}),
    "PATCH /auth/users/*/password": record(204, {}),
    ...over,
  };
  return { map, calls, record };
}

async function open(page: Page, map: ApiMap, role: d.Role = "ADMINISTRADOR", url = "/users") {
  await fixClock(page, "2026-12-18T16:42:00Z");
  await login(page, role);
  const res = await mockApi(page, map);
  await page.goto(url);
  return res;
}

async function settled(page: Page) {
  await expect(page.locator("[aria-modal]:not([role])")).toHaveCount(0);
  await page.waitForTimeout(400);
}

async function noInternals(page: Page) {
  const text = await page.locator("body").innerText();
  expect(text).not.toMatch(/\b(ADMINISTRADOR|SUPERVISOR|OPERATIVO|CONDOMINO|ACTIVE|SUSPENDED|ARCHIVED)\b/);
  expect(text).not.toMatch(/\b[0-9a-f]{24}\b/);
  expect(text).not.toMatch(/colonia|Mi rol:|Password|Operadores/i);
  expect(text.replace(/[\u00A9\u00AE\u2122]/g, "")).not.toMatch(/\p{Extended_Pictographic}/u);
}

const mobile = (page: Page) => (page.viewportSize()?.width ?? 1366) < 768;
const count = (log: { path: string }[], pred: (p: string) => boolean) => log.filter((r) => pred(r.path)).length;
const row = (page: Page, id: string) => page.getByTestId(`users-table-row-${id}`);

async function openUserMenu(page: Page, id: string) {
  await page.getByTestId(mobile(page) ? `users-table-row-${id}` : `user-menu-${id}`).click();
  await expect(page.getByTestId("user-menu-sheet")).toBeVisible();
  await settled(page);
}

async function capture(page: Page, name: string, project: string) {
  const dir = process.env.CAPTURE_DIR;
  if (!dir) return;
  await page.screenshot({ path: `${dir}/despues-${name}-${project === "mobile" ? "movil" : "desktop"}.png`, fullPage: true });
}

test("UI-USUARIOS (1-5, 12, 13): Personal y Condóminos con roles en español, solo lectura y unidades a demanda", async ({ page }, info) => {
  const a = api();
  const res = await open(page, a.map);
  await expect(page).toHaveTitle("Usuarios · condomina");
  await expect(page.getByTestId("users-tab-staff")).toContainText("Personal (5)");
  await expect(page.getByTestId("users-tab-condominos")).toContainText("Condóminos (2)");
  // Laura: Administrador en solo lectura (antes el Select mostraba "SUPERVISOR")
  await expect(row(page, "u1")).toContainText(mobile(page) ? "Administrador · laura@example.test" : "Administrador");
  await expect(row(page, "u1")).toContainText("Solo lectura");
  await expect(page.getByTestId("user-menu-u1")).toHaveCount(0);
  await expect(row(page, "u-administrador")).toContainText("Tú");
  await expect(row(page, "u-administrador")).toContainText("Solo lectura");
  if (!mobile(page)) await expect(row(page, "u-supervisor")).toContainText("Torres del Sol");
  // Mario (suspendido) no está en "Activos"; sí en "Todos"
  await expect(row(page, "u4")).toHaveCount(0);
  await page.getByTestId("users-status-filter").selectOption("all");
  await expect(row(page, "u4")).toContainText("Suspendido");
  await page.getByTestId("users-status-filter").selectOption("active");

  expect(count(res.log, (p) => p === "/user/users")).toBe(1);
  expect(count(res.log, (p) => p === "/board/boards")).toBe(1);
  expect(count(res.log, (p) => p.endsWith("/units"))).toBe(0);
  expect(count(res.log, (p) => p.startsWith("/tenant"))).toBe(0);
  await expect(page.getByTestId("org-select")).toHaveCount(0);
  await noInternals(page);
  await assertDodVisual(page);
  if (mobile(page)) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const s = (await page.getByTestId("users-search").boundingBox())!;
    expect(s.width).toBeGreaterThan(300);
  }
  await capture(page, "usuarios", info.project.name);

  // Menú lateral: "Usuarios" (no "Operadores"), en la barra lateral y en el cajón móvil
  if (mobile(page)) {
    await page.getByTestId("topbar-menu").click();
    await expect(page.getByTestId("app-drawer").getByTestId("nav-item-users")).toContainText("Usuarios");
    await page.getByTestId("app-drawer").getByRole("button", { name: "Cerrar menú" }).click();
    await expect(page.getByTestId("app-drawer")).toHaveCount(0);
  } else {
    await expect(page.getByTestId("app-sidebar").getByTestId("nav-item-users")).toContainText("Usuarios");
  }

  // Condóminos
  await page.getByTestId("users-tab-condominos").click();
  await expect(page.getByTestId("users-condominos-hint")).toBeVisible();
  await expect(page.getByTestId("users-invite")).toHaveCount(0);
  await expect(row(page, "c1")).toContainText("Torres del Sol");
  await expect(row(page, "c1")).toContainText("Torre A-302");
  await expect(row(page, "c2")).toContainText("Sin unidad");
  await expect(row(page, "c3")).toHaveCount(0);
  await expect.poll(() => count(res.log, (p) => p.endsWith("/units"))).toBe(2);
  await page.getByTestId("users-board-filter").selectOption("__none__");
  await expect(row(page, "c1")).toHaveCount(0);
  await expect(row(page, "c2")).toBeVisible();
  await page.getByTestId("users-board-filter").selectOption("");
  await page.getByTestId("users-status-filter").selectOption("archived");
  await expect(row(page, "c3")).toContainText("Desactivado");
  await page.getByTestId("users-status-filter").selectOption("active");
  await noInternals(page);
  await assertDodVisual(page);
  if (mobile(page)) expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await capture(page, "usuarios-condominos", info.project.name);
  await page.getByTestId("users-tab-staff").click();
  await page.getByTestId("users-tab-condominos").click();
  await expect(row(page, "c1")).toBeVisible();
  expect(count(res.log, (p) => p.endsWith("/units"))).toBe(2);
});

test("UI-USUARIOS (6) / S12-03: invitar por correo — sin contraseña temporal, solo Supervisor y Operativo, correo repetido y 1 POST", async ({ page }, info) => {
  const a = api();
  await open(page, a.map);
  await page.getByTestId("users-invite").click();
  await expect(page.getByTestId("users-invite-dialog")).toBeVisible();
  await expect(page.getByTestId("users-invite-role").locator("option")).toHaveText(["Supervisor", "Operativo"]);
  await page.getByTestId("users-invite-name").fill("Luis Pérez");
  await page.getByTestId("users-invite-email").fill("pedro@example.test");
  await page.getByTestId("users-invite-email").blur();
  await expect(page.getByTestId("users-invite-dialog")).toContainText("Esta persona ya tiene acceso.");
  await expect(page.getByTestId("users-invite-submit")).toBeDisabled();
  await page.getByTestId("users-invite-email").fill("Luis.Perez@Example.test");
  // S12-03 (Diseño §2.2): sin campo de contraseña; explica el correo de 72 h
  await expect(page.getByTestId("users-invite-password")).toHaveCount(0);
  await expect(page.getByTestId("users-invite-dialog")).toContainText("Le enviaremos un correo a esta persona para que defina su contraseña");
  await expect(page.getByTestId("users-invite-submit")).toContainText("Enviar invitación");
  await settled(page);
  await noInternals(page);
  await assertDodVisual(page);
  await capture(page, "usuarios-invitar", info.project.name);
  await page.getByTestId("users-invite-submit").click();
  await expect(page.getByTestId("toast")).toContainText("Invitación enviada a luis.perez@example.test");
  const posts = a.calls.filter((c) => c.method === "POST");
  expect(posts).toHaveLength(1);
  expect(posts[0].body).toMatchObject({ fullName: "Luis Pérez", email: "luis.perez@example.test", role: "OPERATIVO", orgId: d.ORG, provisionAccount: true, status: "ACTIVE", sendInvite: true });
  expect(posts[0].body).not.toHaveProperty("tempPassword");
});

test("S12-03: la cuenta se crea pero el correo falla → aviso y «Reintentar envío» no repite el alta", async ({ page }, info) => {
  const a = api();
  a.map["POST /user/users"] = a.record(200, { id: "u-new", invite: { sent: false } });
  await open(page, a.map);
  await page.getByTestId("users-invite").click();
  await page.getByTestId("users-invite-name").fill("Luis Pérez");
  await page.getByTestId("users-invite-email").fill("luis@example.test");
  await page.getByTestId("users-invite-submit").click();
  await expect(page.getByTestId("users-invite-mail-failed")).toContainText("La cuenta se creó, pero no pudimos enviar el correo.");
  await assertDodVisual(page);
  await capture(page, "usuarios-invitar-correo-fallo", info.project.name);
  await page.getByTestId("users-invite-retry").click();
  await expect(page.getByTestId("toast")).toContainText("Invitación enviada a luis@example.test");
  expect(a.calls.filter((c) => c.method === "POST" && c.path === "/user/users")).toHaveLength(1);
  expect(a.calls.filter((c) => c.path === "/user/users/u-new/invite")).toHaveLength(1);
});

test("S12-03: estado «Invitación pendiente»/«vencida», filtro y «Reenviar invitación» (409 → ya activó)", async ({ page }, info) => {
  const invited = { ...person("u5", "Lucía Vega", "OPERATIVO"), accessState: "INVITED", invitedAt: "2026-12-16T18:00:00Z", inviteExpiresAt: "2026-12-19T18:00:00Z" };
  const expired = { ...person("u6", "Tomás Díaz", "SUPERVISOR"), accessState: "INVITE_EXPIRED", invitedAt: "2026-12-10T18:00:00Z", inviteExpiresAt: "2026-12-13T18:00:00Z" };
  const a = api({ "GET /user/users": { body: [...peopleFor("ADMINISTRADOR").map((p) => ({ ...p, accessState: "ACTIVE" })), invited, expired] } });
  let resendStatus = 202;
  a.map["POST /user/users/*/invite"] = (route: Route) => { a.calls.push({ method: "POST", path: new URL(route.request().url()).pathname.replace(/^.*\/condos\/api/, ""), body: route.request().postDataJSON() }); return route.fulfill({ status: resendStatus, json: { sent: true } }); };
  await open(page, a.map);
  await expect(row(page, "u5")).toContainText("Invitación pendiente");
  await expect(row(page, "u6")).toContainText("Invitación vencida");
  if (!mobile(page)) {
    await expect(row(page, "u5")).toContainText("Enviada el 16 dic 2026");
    await expect(row(page, "u6")).toContainText("Venció el 13 dic 2026");
  }
  await page.getByTestId("users-status-filter").selectOption("invited");
  await expect(row(page, "u5")).toBeVisible();
  await expect(row(page, "u6")).toBeVisible();
  await expect(row(page, "u3")).toHaveCount(0);
  await assertDodVisual(page);
  await capture(page, "usuarios-invitacion-pendiente", info.project.name);
  await openUserMenu(page, "u5");
  await expect(page.getByTestId("user-resend-u5")).toBeVisible();
  await page.getByTestId("user-resend-u5").click();
  await expect(page.getByTestId("toast").last()).toContainText("Invitación reenviada a lucía@example.test");
  resendStatus = 409;
  await openUserMenu(page, "u6");
  await page.getByTestId("user-resend-u6").click();
  await expect(page.getByTestId("toast").last()).toContainText("Tomás Díaz ya activó su cuenta.");
  // a quien ya activó no se le ofrece
  await page.getByTestId("users-status-filter").selectOption("active");
  await openUserMenu(page, "u3");
  await expect(page.getByTestId("user-resend-u3")).toHaveCount(0);
  await noInternals(page);
});

test("UI-USUARIOS (7): el SUPERVISOR solo invita Operativos y no actúa sobre administradores ni supervisores", async ({ page }) => {
  const a = api({}, "SUPERVISOR");
  await open(page, a.map, "SUPERVISOR");
  await expect(row(page, "u1")).toContainText("Solo lectura");
  await expect(row(page, "u-supervisor")).toContainText("Solo lectura");
  await expect(page.getByTestId("user-menu-u1")).toHaveCount(0);
  await expect(page.getByTestId("user-menu-u-supervisor")).toHaveCount(0);
  await openUserMenu(page, "u3");
  await expect(page.getByTestId("user-edit-u3")).toBeVisible();
  await expect(page.getByTestId("user-role-u3")).toHaveCount(0);
  await assertDodVisual(page);
  await page.keyboard.press("Escape");
  await page.getByTestId("user-menu-sheet").waitFor({ state: "detached" }).catch(() => undefined);
  await page.goto("/users");
  await page.getByTestId("users-invite").click();
  await expect(page.getByTestId("users-invite-role").locator("option")).toHaveText(["Operativo"]);
  expect(a.calls.filter((c) => c.method !== "GET")).toEqual([]);
});

test("UI-USUARIOS (8): cambiar rol con confirmación; el Select no envía nada por sí solo", async ({ page }) => {
  const a = api();
  await open(page, a.map);
  await openUserMenu(page, "u3");
  await page.getByTestId("user-role-u3").click();
  await expect(page.getByTestId("user-role-dialog")).toContainText("Cambiar rol de Pedro Ramírez");
  await expect(page.getByTestId("user-role-select")).toHaveValue("OPERATIVO");
  await expect(page.getByTestId("user-role-submit")).toBeDisabled();
  await page.getByTestId("user-role-select").selectOption("SUPERVISOR");
  expect(a.calls).toEqual([]);
  await settled(page);
  await assertDodVisual(page);
  await page.getByTestId("user-role-submit").click();
  await expect(page.getByTestId("toast")).toContainText("Ahora es Supervisor");
  expect(a.calls).toEqual([{ method: "PATCH", path: `/user/users/u3/orgs/${d.ORG}/role`, body: { role: "SUPERVISOR" } }]);
});

test("UI-USUARIOS (9): suspender y desactivar piden confirmación", async ({ page }) => {
  const a = api();
  await open(page, a.map);
  await openUserMenu(page, "u3");
  await page.getByTestId("user-suspend-u3").click();
  await expect(page.getByTestId("user-suspend-dialog")).toContainText("¿Suspender el acceso de Pedro Ramírez?");
  await settled(page);
  await assertDodVisual(page);
  await page.getByTestId("user-suspend-dialog-cancel").click();
  expect(a.calls).toEqual([]);
  await openUserMenu(page, "u3");
  await page.getByTestId("user-suspend-u3").click();
  await page.getByTestId("user-suspend-dialog-confirm").click();
  await expect(page.getByTestId("toast")).toContainText("Acceso suspendido");
  expect(a.calls).toEqual([{ method: "PATCH", path: `/user/users/u3/orgs/${d.ORG}/status`, body: { status: "SUSPENDED" } }]);

  await openUserMenu(page, "u-supervisor");
  await page.getByTestId("user-archive-u-supervisor").click();
  await expect(page.getByTestId("user-archive-dialog")).toContainText("¿Desactivar el acceso de Ana López?");
  expect(a.calls.filter((c) => c.method === "DELETE")).toEqual([]);
  await page.getByTestId("user-archive-dialog-confirm").click();
  await expect(page.getByTestId("toast").last()).toContainText("Acceso desactivado");
  expect(a.calls.filter((c) => c.method === "DELETE").map((c) => c.path)).toEqual(["/user/users/u-supervisor"]);
});

test("UI-USUARIOS (9): reactivar a un suspendido sin confirmación; a un desactivado no se le ofrece", async ({ page }) => {
  const a = api();
  await open(page, a.map);
  await page.getByTestId("users-status-filter").selectOption("all");
  await openUserMenu(page, "u4");
  await expect(page.getByTestId("user-suspend-u4")).toHaveCount(0);
  await page.getByTestId("user-reactivate-u4").click();
  await expect(page.getByTestId("toast")).toContainText("Acceso reactivado");
  expect(a.calls).toEqual([{ method: "PATCH", path: `/user/users/u4/orgs/${d.ORG}/status`, body: { status: "ACTIVE" } }]);
  await page.getByTestId("users-tab-condominos").click();
  await page.getByTestId("users-status-filter").selectOption("archived");
  await openUserMenu(page, "c3");
  await expect(page.getByTestId("user-reactivate-c3")).toHaveCount(0);
  await expect(page.getByTestId("user-archive-c3")).toHaveCount(0);
});

test("UI-USUARIOS (10): editar solo el correo no hace PUT; 409 deja el Dialog abierto; nombre y correo en orden", async ({ page }) => {
  let emailStatus = 409;
  const a = api();
  a.map["PATCH /auth/users/*/email"] = (route: Route) => {
    a.calls.push({ method: "PATCH", path: new URL(route.request().url()).pathname.replace(/^.*\/condos\/api/, ""), body: route.request().postDataJSON() });
    return route.fulfill({ status: emailStatus, json: {} });
  };
  await open(page, a.map);
  await openUserMenu(page, "u3");
  await page.getByTestId("user-edit-u3").click();
  await expect(page.getByTestId("user-edit-submit")).toBeDisabled();
  await page.getByTestId("user-edit-email").fill("pedro.r@example.test");
  await page.getByTestId("user-edit-submit").click();
  await expect(page.getByTestId("user-edit-dialog")).toContainText("No se guardó el correo: ya lo usa otra cuenta.");
  expect(a.calls.map((c) => `${c.method} ${c.path}`)).toEqual(["PATCH /auth/users/u3/email"]);

  // nombre y correo: primero el PUT con {fullName} sin email, luego el PATCH; el 409 dice qué sí se guardó
  await page.getByTestId("user-edit-name").fill("Pedro Ramírez Luna");
  // CI (UI-USUARIOS 10): el guardado parcial dispara onPartial → GET /user/users. Se espera esa recarga antes de
  // seguir, para no teclear mientras la lista se vuelve a pintar.
  const reload = page.waitForResponse((r) => r.request().method() === "GET" && new URL(r.url()).pathname.endsWith("/user/users"));
  await page.getByTestId("user-edit-submit").click();
  await expect(page.getByTestId("user-edit-dialog")).toContainText("Se guardó el nombre, pero no el correo: ya lo usa otra cuenta.");
  await reload;
  expect(a.calls.slice(1).map((c) => `${c.method} ${c.path}`)).toEqual(["PUT /user/users/u3", "PATCH /auth/users/u3/email"]);
  expect(a.calls[1].body).toEqual({ fullName: "Pedro Ramírez Luna" });

  // contraseña débil: error antes de cualquier petición
  const before = a.calls.length;
  await page.getByTestId("user-edit-reset-password").click();
  await page.getByTestId("user-edit-password").fill("corta");
  await page.getByTestId("user-edit-password").blur();
  await expect(page.getByTestId("user-edit-dialog")).toContainText("al menos 10 caracteres");
  await expect(page.getByTestId("user-edit-submit")).toBeDisabled();
  await page.getByTestId("user-edit-password").fill("");
  emailStatus = 204;
  await settled(page);
  // Antes de guardar: los campos conservan lo escrito y el botón está habilitado (en CI quedó deshabilitado).
  await expect(page.getByTestId("user-edit-password")).toHaveValue("");
  await expect(page.getByTestId("user-edit-name")).toHaveValue("Pedro Ramírez Luna");
  await expect(page.getByTestId("user-edit-email")).toHaveValue("pedro.r@example.test");
  await expect(page.getByTestId("user-edit-submit")).toBeEnabled();
  await assertDodVisual(page);
  await page.getByTestId("user-edit-submit").click();
  await expect(page.getByTestId("toast")).toContainText("Cambios guardados");
  // el reintento no repite el nombre ya guardado
  expect(a.calls.slice(before).map((c) => `${c.method} ${c.path}`)).toEqual(["PATCH /auth/users/u3/email"]);
});

test("UI-USUARIOS (11): D-6 — error con Reintentar, unidades que fallan y lista vacía", async ({ page }) => {
  let fail = true;
  const a = api({
    "GET /user/users": (route: Route) => (fail ? route.fulfill({ status: 500, json: {} }) : route.fulfill({ json: peopleFor("ADMINISTRADOR") })),
    [`GET /board/boards/${A}/units`]: { status: 500, body: {} },
  });
  const res = await open(page, a.map);
  await expect(page.getByTestId("users-error")).toContainText("No pudimos cargar los usuarios.");
  await assertDodVisual(page);
  fail = false;
  await page.getByRole("button", { name: "Reintentar" }).click();
  await expect(row(page, "u3")).toBeVisible();
  expect(count(res.log, (p) => p === "/user/users")).toBe(2);
  await page.getByTestId("users-tab-condominos").click();
  await expect(page.getByTestId("users-units-error")).toContainText("No pudimos cargar las unidades de Arboledas.");
  await expect(row(page, "c1")).toContainText("Torre A-302");
  await expect(row(page, "c2")).not.toContainText("Sin unidad");
  if (!mobile(page)) await expect(row(page, "c2")).toContainText("—");
  await assertDodVisual(page);
  const before = count(res.log, (p) => p.endsWith("/units"));
  await page.getByTestId("users-units-error").getByRole("button", { name: "Reintentar" }).click();
  await expect.poll(() => count(res.log, (p) => p.endsWith("/units"))).toBe(before + 1);
  expect(res.log.filter((r) => r.path.endsWith("/units")).at(-1)!.path).toContain(A);
});

test("UI-USUARIOS (11): sin condóminos — vacío con 'Ir a Condominios'", async ({ page }) => {
  const a = api({ "GET /user/users": { body: peopleFor("ADMINISTRADOR").filter((p) => p.orgs[0].role !== "CONDOMINO") } });
  await open(page, a.map, "ADMINISTRADOR", "/users?tab=condominos");
  await expect(page.getByTestId("users-empty")).toContainText("Aún no hay condóminos con acceso");
  await page.getByTestId("users-tab-staff").click();
  await page.getByTestId("users-search").fill("zzz");
  await expect(page.getByTestId("users-empty-filter")).toContainText("Nadie coincide con estos filtros.");
  await page.getByRole("button", { name: "Limpiar filtros" }).click();
  await expect(row(page, "u3")).toBeVisible();
});
