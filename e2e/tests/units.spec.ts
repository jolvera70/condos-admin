// UI-PERSONAL V-1 (ui-op-cond.md): Unidades del operativo y del administrador con la API simulada.
import { expect, test, type Page, type Route } from "@playwright/test";
import * as d from "../fixtures/data";
import { assertDodVisual, fixClock, login, mockApi, type ApiMap } from "../fixtures/harness";
import { A, NOW, T, adminQs, capture, noInternals, people as staffPeople, staffApi, units as staffUnits } from "../fixtures/staff";

async function open(page: Page, role: d.Role, url: string, over: ApiMap = {}) {
  await fixClock(page, NOW);
  await login(page, role);
  const a = staffApi(role, over);
  const res = await mockApi(page, a.map);
  await page.goto(url);
  return { ...a, ...res };
}
const mobile = (page: Page) => (page.viewportSize()?.width ?? 1366) < 768;
const unitGets = (log: { method: string; path: string }[]) => log.filter((c) => c.method === "GET" && c.path === `/board/boards/${T}/units`).length;
/** En móvil las acciones están en la hoja que abre la fila. */
async function action(page: Page, id: string, testId: string, admin: boolean) {
  if (mobile(page)) await page.getByTestId(`units-table-row-${id}`).click();
  else if (admin) await page.getByTestId(`unit-menu-${id}`).click();
  await page.getByTestId(testId).click();
}

test("V-1 (1, 2, 3, 4, 8): operativo — badges sin enums, baja con confirmación sin recargar, duplicado bloqueado y sin Editar ni Dar acceso", async ({ page }, info) => {
  const a = await open(page, "OPERATIVO", "/unidades");
  await expect(page.getByTestId("units-tab-active")).toContainText("Activas (3)");
  await expect(page.getByTestId("units-tab-inactive")).toContainText("Dadas de baja (1)");
  await expect(page.getByTestId("op-units")).toContainText("3 activas en Torres del Sol");
  // orden natural
  const titles = await page.getByTestId("units-table").innerText();
  expect(titles.indexOf("Casa 2")).toBeLessThan(titles.indexOf("Casa 10"));
  await expect(page.getByTestId("units-table")).toContainText("2 de 4"); // S10-03: personas con acceso
  await expect(page.getByTestId("units-table")).toContainText("Sin acceso");
  await expect(page.getByTestId("units-table")).not.toContainText("Comité"); // el comité solo lo ve el admin
  await expect(page.getByTestId("unit-access-btn-un2")).toHaveCount(0); // el operativo no da acceso
  await noInternals(page);
  await assertDodVisual(page);
  await capture(page, "op-unidades", info.project.name);
  if (mobile(page)) expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  // 4: ni Editar ni Dar acceso
  await expect(page.getByTestId("unit-edit-un2")).toHaveCount(0);
  await expect(page.getByTestId("unit-access-un2")).toHaveCount(0);
  // 2: baja con confirmación, sin volver a pedir la lista
  const gets = unitGets(a.log);
  await action(page, "un2", "unit-deactivate-un2", false);
  await expect(page.getByTestId("unit-deactivate-dialog")).toContainText("¿Dar de baja Casa 2?");
  expect(a.calls.filter((c) => c.method === "PATCH")).toHaveLength(0);
  await page.getByTestId("unit-deactivate-confirm").click();
  await expect(page.getByTestId("toast")).toContainText("Unidad dada de baja");
  expect(a.calls.filter((c) => c.method === "PATCH")).toEqual([{ method: "PATCH", path: "/board/units/un2/status", query: "", body: { status: "INACTIVE" } }]);
  await expect(page.getByTestId("units-tab-inactive")).toContainText("Dadas de baja (2)");
  expect(unitGets(a.log)).toBe(gets);
  // 3: duplicado contra una dada de baja, sin importar mayúsculas
  await page.getByTestId("units-create").click();
  await expect(page.getByTestId("unit-form")).toContainText("El acceso del condómino lo da la administración desde Condominios › Unidades.");
  await page.getByTestId("unit-form-identifier").fill("casa 3");
  await page.getByTestId("unit-form-submit").click();
  await expect(page.getByTestId("unit-form")).toContainText("Ya existe una unidad con ese identificador en este condominio.");
  expect(a.calls.filter((c) => c.method === "POST")).toHaveLength(0);
  await page.getByTestId("unit-form-identifier").fill("Casa 11");
  await page.getByTestId("unit-form-owner").fill("Marta Gil");
  await page.getByTestId("unit-form-submit").click();
  await expect(page.getByTestId("toast").last()).toContainText("Unidad agregada");
  expect(a.calls.find((c) => c.method === "POST")).toMatchObject({ path: `/board/boards/${T}/units`, body: { identifier: "Casa 11", ownerName: "Marta Gil" } });
});

test("V-1 (5, 6) / S10-03 / S12-03: administrador — Dar acceso por invitación (sin contraseña), 409 con texto propio, el reintento solo repite la vinculación y el correo va después", async ({ page }, info) => {
  let userStatus = 409;
  let linkStatus = 500;
  const a = await open(page, "ADMINISTRADOR", `/board-units?${adminQs()}`, {
    "POST /user/users/*/invite": (route: Route) => { a.calls.push({ method: "POST", path: new URL(route.request().url()).pathname.replace(/^.*\/condos\/api/, ""), query: "", body: route.request().postDataJSON() }); return route.fulfill({ status: 202, json: { sent: true } }); },
    "POST /user/users": (route: Route) => { a.calls.push({ method: "POST", path: "/user/users", query: "", body: route.request().postDataJSON() }); return route.fulfill({ status: userStatus, json: userStatus === 200 ? { id: "c-new" } : { message: "duplicate key" } }); },
    "POST /board/units/*/residents": (route: Route) => { a.calls.push({ method: "POST", path: new URL(route.request().url()).pathname.replace(/^.*\/condos\/api/, ""), query: "", body: route.request().postDataJSON() }); return route.fulfill({ status: linkStatus, json: {} }); },
  });
  await expect(page.getByTestId("admin-units")).toContainText("Condominios");
  await expect(page.getByTestId("units-table")).toContainText("Comité");
  await expect(page.getByTestId("units-table")).toContainText("2 de 4");
  await expect(page.getByTestId("units-table")).toContainText("4 de 4");
  // "Dar acceso" a la vista cuando hay lugar, también en móvil (S10-05, S10-REV-04)
  await expect(page.getByTestId("unit-access-btn-un2")).toBeVisible();
  await expect(page.getByTestId("unit-access-btn-un10")).toHaveCount(0); // 4 de 4: sin lugar
  await assertDodVisual(page);
  await capture(page, "admin-board-units", info.project.name);
  await action(page, "un2", "unit-access-un2", true);
  await expect(page.getByTestId("unit-access-name")).toHaveValue("Jorge Ruiz");
  // S12-03 (Diseño §2.3): sin contraseña temporal; el texto explica el correo de 72 h
  await expect(page.getByTestId("unit-access-password")).toHaveCount(0);
  await expect(page.getByTestId("unit-access-dialog")).toContainText("Le enviaremos un correo para que defina su contraseña");
  await expect(page.getByTestId("unit-access-submit")).toContainText("Enviar invitación");
  await page.getByTestId("unit-access-email").fill("jorge@");
  await page.getByTestId("unit-access-submit").click();
  await expect(page.getByTestId("unit-access-dialog")).toContainText("Escribe un correo válido");
  expect(a.calls.filter((c) => c.path === "/user/users")).toHaveLength(0);
  await assertDodVisual(page);
  await capture(page, "dar-acceso-invitacion", info.project.name);
  await page.getByTestId("unit-access-email").fill("jorge@example.test");
  await page.getByTestId("unit-access-submit").click();
  await expect(page.getByTestId("unit-access-error")).toContainText("Ya existe una cuenta con ese correo.");
  await expect(page.getByTestId("unit-access-dialog")).not.toContainText("duplicate key");
  userStatus = 200;
  await page.getByTestId("unit-access-submit").click();
  const unlinked = "La cuenta ya se creó, pero falta vincularla a la unidad. Pulsa «Reintentar»";
  await expect(page.getByTestId("unit-access-error")).toContainText(unlinked);
  const posts = a.calls.filter((c) => c.path === "/user/users").length;
  expect(a.calls.filter((c) => c.path === "/user/users").at(-1)!.body).toMatchObject({ email: "jorge@example.test", role: "CONDOMINO", provisionAccount: true, orgId: d.ORG, sendInvite: false });
  expect(a.calls.filter((c) => c.path === "/user/users").at(-1)!.body).not.toHaveProperty("tempPassword");
  expect(a.calls.filter((c) => c.path.endsWith("/invite"))).toHaveLength(0); // sin vincular, no se invita
  // OC-REV-02: cerrar y reabrir conserva la cuenta creada; el reintento NO repite el POST (evita el 409 y la cuenta huérfana)
  await page.getByTestId("unit-access-dialog").getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByTestId("unit-access-dialog")).toHaveCount(0);
  await action(page, "un2", "unit-access-un2", true);
  await expect(page.getByTestId("unit-access-error")).toContainText(unlinked);
  await expect(page.getByTestId("unit-access-email")).toHaveValue("jorge@example.test");
  await expect(page.getByTestId("unit-access-submit")).toContainText("Reintentar");
  linkStatus = 200;
  await page.getByTestId("unit-access-submit").click(); // "Reintentar"
  await expect(page.getByTestId("toast")).toContainText("Invitación enviada a jorge@example.test");
  expect(a.calls.filter((c) => c.path === "/user/users").length).toBe(posts);
  expect(a.calls.filter((c) => c.path === "/board/units/un2/residents").at(-1)!.body).toEqual({ userId: "c-new" });
  // paso 3: la invitación, DESPUÉS de vincular, con la unidad y el condominio para el correo
  const order = a.calls.map((c) => c.path);
  expect(order.lastIndexOf("/user/users/c-new/invite")).toBeGreaterThan(order.lastIndexOf("/board/units/un2/residents"));
  expect(a.calls.find((c) => c.path === "/user/users/c-new/invite")!.body).toMatchObject({ unitIdentifier: "Casa 2" });
  expect(a.calls.filter((c) => c.method === "PUT")).toHaveLength(0); // sin comité: no hay PUT
  // S10-03: editar ya no manda residentUserId (el acceso se da y se quita con /residents)
  await action(page, "un1", "unit-edit-un1", true);
  await expect(page.getByTestId("unit-form-committee")).toBeVisible();
  await page.getByTestId("unit-form-owner").fill("Lucía Pérez Gil");
  await page.getByTestId("unit-form-submit").click();
  await expect(page.getByTestId("toast").last()).toContainText("Cambios guardados");
  expect(a.calls.filter((c) => c.method === "PUT").at(-1)).toMatchObject({ path: "/board/units/un1", body: { identifier: "Casa 1", ownerName: "Lucía Pérez Gil", committeeMember: true } });
  expect(a.calls.filter((c) => c.method === "PUT").at(-1)!.body).not.toHaveProperty("residentUserId");
  await noInternals(page);
});

test("S10-03 (ARQ-69): personas con acceso — lista con nombre y correo, quitar con confirmación, 4 de 4 sin «Dar acceso», 409 y paso siguiente al agregar", async ({ page }, info) => {
  let linkStatus = 409;
  let removed = false; // el servidor ya no devuelve a c2 tras el DELETE
  const a = await open(page, "ADMINISTRADOR", `/board-units?${adminQs()}`, {
    [`GET /board/boards/${T}/units`]: (route: Route) => route.fulfill({ json: { content: staffUnits.map((u) => (u.id === "un1" && removed ? { ...u, residentUserIds: ["c1"] } : u)), last: true } }),
    "DELETE /board/units/*/residents/*": (route: Route) => { removed = true; a.calls.push({ method: "DELETE", path: new URL(route.request().url()).pathname.replace(/^.*\/condos\/api/, ""), query: "", body: null }); return route.fulfill({ json: { ...staffUnits[0], residentUserIds: ["c1"] } }); },
    "GET /user/users": { body: [...staffPeople, { id: "c2", fullName: "Mario Sánchez", email: "mario@example.test", orgs: [{ orgId: d.ORG, role: "CONDOMINO", status: "ACTIVE" }] }] },
    "POST /board/boards/*/units": (route: Route) => { a.calls.push({ method: "POST", path: new URL(route.request().url()).pathname.replace(/^.*\/condos\/api/, ""), query: "", body: route.request().postDataJSON() }); return route.fulfill({ status: 201, json: { id: "un-new", boardId: T, identifier: "Casa 11", residentUserIds: [], status: "ACTIVE" } }); },
    "POST /board/units/*/residents": (route: Route) => { a.calls.push({ method: "POST", path: new URL(route.request().url()).pathname.replace(/^.*\/condos\/api/, ""), query: "", body: route.request().postDataJSON() }); return route.fulfill({ status: linkStatus, json: {} }); },
  });
  await expect(page.getByTestId("units-table")).toBeVisible();
  // lista de Casa 1 (2 de 4)
  if (mobile(page)) await action(page, "un1", "unit-people-un1", true);
  else await page.getByTestId("unit-access-count-un1").click();
  const dlg = page.getByTestId("unit-people-dialog");
  await expect(dlg).toContainText("Personas con acceso a Casa 1");
  await expect(dlg).toContainText("2 de 4 personas");
  await expect(page.getByTestId("unit-person-c1")).toContainText("Lucía Pérez");
  await expect(page.getByTestId("unit-person-c1")).toContainText("lucia@example.test");
  await expect(page.getByTestId("unit-person-c2")).toContainText("Mario Sánchez");
  await expect(page.getByTestId("unit-people-add")).toBeVisible();
  await assertDodVisual(page);
  await capture(page, "admin-unit-people", info.project.name);
  await noInternals(page);
  // quitar acceso con confirmación
  await page.getByTestId("unit-person-remove-c2").click();
  await expect(page.getByTestId("unit-person-remove-dialog")).toContainText("¿Quitar el acceso de Mario Sánchez?");
  await expect(page.getByTestId("unit-person-remove-dialog")).toContainText("Su cuenta no se borra.");
  expect(a.calls.filter((c) => c.method === "DELETE")).toHaveLength(0);
  await page.getByTestId("unit-person-remove-confirm").click();
  await expect(page.getByTestId("toast")).toContainText("Acceso retirado");
  expect(a.calls.filter((c) => c.method === "DELETE").map((c) => c.path)).toEqual(["/board/units/un1/residents/c2"]);
  await expect(page.getByTestId("unit-people-count")).toContainText("1 de 4 personas");
  await expect(page.getByTestId("unit-person-c2")).toHaveCount(0);
  // "Dar acceso" desde la lista: 2.ª persona, sin la casilla del comité (es de la unidad)
  await page.getByTestId("unit-people-add").click();
  await expect(page.getByTestId("unit-access-slot")).toContainText("Será la persona 2 de 4");
  await expect(page.getByTestId("unit-access-committee")).toHaveCount(0);
  await page.getByTestId("unit-access-dialog").getByRole("button", { name: "Cancelar" }).click();
  await page.getByTestId("unit-people-close").click();
  // Casa 10: 4 de 4 → sin «Dar acceso» y con el aviso
  if (mobile(page)) await action(page, "un10", "unit-people-un10", true);
  else await page.getByTestId("unit-access-count-un10").click();
  await expect(page.getByTestId("unit-people-full")).toContainText("ya tiene 4 personas con acceso");
  await expect(page.getByTestId("unit-people-add")).toHaveCount(0);
  await page.getByTestId("unit-people-close").click();
  if (mobile(page)) await page.getByTestId("units-table-row-un10").click();
  else await page.getByTestId("unit-menu-un10").click();
  await expect(page.getByTestId("unit-access-un10")).toHaveCount(0);
  await page.keyboard.press("Escape");
  // paso siguiente al agregar una unidad; el servidor responde 409 (llena) al vincular
  await page.getByTestId("units-create").click();
  await page.getByTestId("unit-form-identifier").fill("Casa 11");
  await page.getByTestId("unit-form-submit").click();
  await expect(page.getByTestId("unit-created-dialog")).toContainText("Unidad agregada");
  await expect(page.getByTestId("unit-created-dialog")).toContainText("¿Quieres darle acceso al condómino de Casa 11 ahora?");
  await page.getByTestId("unit-created-access").click();
  await expect(page.getByTestId("unit-access-dialog")).toContainText("Dar acceso a Casa 11");
  await page.getByTestId("unit-access-name").fill("Sofía Núñez");
  await page.getByTestId("unit-access-email").fill("sofia@example.test");
  await page.getByTestId("unit-access-submit").click();
  await expect(page.getByTestId("unit-access-error")).toContainText("la unidad ya tiene 4 personas con acceso");
  linkStatus = 200;
  await page.getByTestId("unit-access-submit").click();
  // S12-03 (Diseño §2.3, criterio 4): el correo falla (no simulado) → la unidad queda con la persona y se avisa
  await expect(page.getByTestId("toast").last()).toContainText("Acceso creado para Casa 11, pero no pudimos enviar el correo. Reenvía la invitación desde «Personas con acceso».");
  expect(a.calls.filter((c) => c.path === "/board/units/un-new/residents").at(-1)!.body).toEqual({ userId: "c-new" });
});

test("S12-03: personas con acceso — «Invitación pendiente» y «Reenviar invitación» (sin doble envío; 429 con texto propio)", async ({ page }, info) => {
  let status = 202;
  const a = await open(page, "ADMINISTRADOR", `/board-units?${adminQs()}`, {
    "GET /user/users": { body: [...staffPeople, { id: "c2", fullName: "Mario Sánchez", email: "mario@example.test", orgs: [{ orgId: d.ORG, role: "CONDOMINO", status: "ACTIVE" }], accessState: "INVITED", invitedAt: "2026-12-15T18:00:00Z", inviteExpiresAt: "2026-12-18T18:00:00Z" }] },
    "POST /user/users/*/invite": (route: Route) => { a.calls.push({ method: "POST", path: new URL(route.request().url()).pathname.replace(/^.*\/condos\/api/, ""), query: "", body: route.request().postDataJSON() }); return route.fulfill({ status, json: { sent: true } }); },
  });
  await expect(page.getByTestId("units-table")).toBeVisible();
  if (mobile(page)) await action(page, "un1", "unit-people-un1", true);
  else await page.getByTestId("unit-access-count-un1").click();
  const dlg = page.getByTestId("unit-people-dialog");
  await expect(dlg.getByTestId("resident-status-c2")).toContainText("Invitación pendiente");
  await expect(dlg.getByTestId("resident-resend-c1")).toHaveCount(0); // c1 sin invitación pendiente
  await assertDodVisual(page);
  await capture(page, "personas-con-acceso-invitacion", info.project.name);
  await dlg.getByTestId("resident-resend-c2").click();
  await expect(page.getByTestId("toast").last()).toContainText("Invitación reenviada a mario@example.test");
  expect(a.calls.filter((c) => c.path === "/user/users/c2/invite")).toHaveLength(1);
  expect(a.calls.find((c) => c.path === "/user/users/c2/invite")!.body).toMatchObject({ unitIdentifier: "Casa 1" });
  status = 429;
  await dlg.getByTestId("resident-resend-c2").click();
  await expect(page.getByTestId("toast").last()).toContainText("Ya enviamos varias invitaciones a esta persona. Espera unos minutos.");
  await noInternals(page);
});

test("S10-05 (S10-REV-04/05): en 390 px «Dar acceso» y «n de 4» están a la vista y «Personas con acceso» no corta nombre ni correo", async ({ page }, info) => {
  test.skip(!mobile(page), "solo móvil");
  const a = await open(page, "ADMINISTRADOR", `/board-units?${adminQs()}`, {
    "GET /user/users": { body: [...staffPeople, { id: "c2", fullName: "Mario Sánchez", email: "mario@example.test", orgs: [{ orgId: d.ORG, role: "CONDOMINO", status: "ACTIVE" }] }] },
  });
  await expect(page.getByTestId("units-table")).toBeVisible();
  const btn = page.getByTestId("unit-access-btn-un2");
  await expect(btn).toBeVisible();
  expect((await btn.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  // el botón abre "Dar acceso" (no la hoja de acciones de la fila)
  await btn.click();
  await expect(page.getByTestId("unit-access-dialog")).toContainText("Dar acceso a Casa 2");
  await expect(page.getByTestId("unit-menu")).not.toBeVisible();
  await page.getByTestId("unit-access-dialog").getByRole("button", { name: "Cancelar" }).click();
  // "2 de 4" abre "Personas con acceso"
  await page.getByTestId("unit-access-count-un1").click();
  const row = page.getByTestId("unit-person-c1");
  await expect(row).toContainText("Lucía Pérez");
  await expect(row).toContainText("lucia@example.test");
  const clipped = (txt: string) => row.getByText(txt, { exact: true }).evaluate((el) => {
    const e = el as HTMLElement;
    return { clip: e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1, h: e.getBoundingClientRect().height,
      lh: parseFloat(getComputedStyle(e).lineHeight) || 16 };
  });
  const name = await clipped("Lucía Pérez");
  expect(name.clip).toBe(false);
  const mail = await clipped("lucia@example.test");
  expect(mail.clip).toBe(false);
  expect(mail.h).toBeLessThan(mail.lh * 1.5); // una sola línea: el correo no se parte
  // "Quitar acceso" queda debajo de nombre y correo
  const nameBox = (await row.getByText("Lucía Pérez", { exact: true }).boundingBox())!;
  const rmBox = (await page.getByTestId("unit-person-remove-c1").boundingBox())!;
  expect(rmBox.y).toBeGreaterThan(nameBox.y + nameBox.height - 1);
  expect(rmBox.height).toBeGreaterThanOrEqual(44);
  await assertDodVisual(page);
  await capture(page, "admin-unit-people-390-s10-05", info.project.name);
  expect(a.calls.filter((c) => c.method !== "GET")).toHaveLength(0);
});

test("V-1 (7): supervisor con condominio ajeno → admin-board-forbidden; error y vacío", async ({ page }) => {
  await open(page, "SUPERVISOR", `/board-units?${adminQs(A, "Arboledas")}`, { [`GET /board/boards/${A}/units`]: { status: 403, body: {} } });
  await expect(page.getByTestId("admin-board-forbidden")).toBeVisible();
  await expect(page.getByRole("button", { name: "Reintentar" })).toHaveCount(0);
  await page.unroute("**/condos/api/**");
  await mockApi(page, staffApi("ADMINISTRADOR").map);
  await page.goto(`/board-units?${adminQs(A, "Arboledas")}`);
  await expect(page.getByTestId("units-empty")).toContainText("Este condominio aún no tiene unidades");
  await page.unroute("**/condos/api/**");
  await mockApi(page, staffApi("ADMINISTRADOR", { [`GET /board/boards/${T}/units`]: { status: 500, body: {} } }).map);
  await page.goto(`/board-units?${adminQs()}`);
  await expect(page.getByTestId("units-error")).toContainText("No pudimos cargar las unidades.");
});
