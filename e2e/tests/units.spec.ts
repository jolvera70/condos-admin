// UI-PERSONAL V-1 (ui-op-cond.md): Unidades del operativo y del administrador con la API simulada.
import { expect, test, type Page, type Route } from "@playwright/test";
import * as d from "../fixtures/data";
import { assertDodVisual, fixClock, login, mockApi, type ApiMap } from "../fixtures/harness";
import { A, NOW, T, adminQs, capture, noInternals, staffApi } from "../fixtures/staff";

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
  await expect(page.getByTestId("units-table")).toContainText("Con acceso");
  await expect(page.getByTestId("units-table")).not.toContainText("Comité"); // el comité solo lo ve el admin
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

test("V-1 (5, 6): administrador — Dar acceso valida la contraseña, 409 con texto propio y el reintento solo repite el PUT", async ({ page }, info) => {
  let userStatus = 409;
  let putStatus = 500;
  const a = await open(page, "ADMINISTRADOR", `/board-units?${adminQs()}`, {
    "POST /user/users": (route: Route) => { a.calls.push({ method: "POST", path: "/user/users", query: "", body: route.request().postDataJSON() }); return route.fulfill({ status: userStatus, json: userStatus === 200 ? { id: "c-new" } : { message: "duplicate key" } }); },
    "PUT /board/units/*": (route: Route) => { a.calls.push({ method: "PUT", path: new URL(route.request().url()).pathname.replace(/^.*\/condos\/api/, ""), query: "", body: route.request().postDataJSON() }); return route.fulfill({ status: putStatus, json: {} }); },
  });
  await expect(page.getByTestId("admin-units")).toContainText("Condominios");
  await expect(page.getByTestId("units-table")).toContainText("Comité");
  await assertDodVisual(page);
  await capture(page, "admin-board-units", info.project.name);
  await action(page, "un2", "unit-access-un2", true);
  await expect(page.getByTestId("unit-access-name")).toHaveValue("Jorge Ruiz");
  await page.getByTestId("unit-access-email").fill("jorge@example.test");
  await page.getByTestId("unit-access-password").fill("123");
  await page.getByTestId("unit-access-submit").click();
  await expect(page.getByTestId("unit-access-dialog")).toContainText("al menos 10 caracteres");
  expect(a.calls.filter((c) => c.path === "/user/users")).toHaveLength(0);
  await page.getByTestId("unit-access-password").fill("fresa-limon-tamarindo");
  await page.getByTestId("unit-access-submit").click();
  await expect(page.getByTestId("unit-access-error")).toContainText("Ya existe una cuenta con ese correo.");
  await expect(page.getByTestId("unit-access-dialog")).not.toContainText("duplicate key");
  userStatus = 200;
  await page.getByTestId("unit-access-submit").click();
  const unlinked = "La cuenta ya se creó, pero falta vincularla a la unidad. Pulsa «Reintentar»";
  await expect(page.getByTestId("unit-access-error")).toContainText(unlinked);
  const posts = a.calls.filter((c) => c.path === "/user/users").length;
  expect(a.calls.filter((c) => c.path === "/user/users").at(-1)!.body).toMatchObject({ email: "jorge@example.test", role: "CONDOMINO", provisionAccount: true, orgId: d.ORG });
  // OC-REV-02: cerrar y reabrir conserva la cuenta creada; el reintento NO repite el POST (evita el 409 y la cuenta huérfana)
  await page.getByTestId("unit-access-dialog").getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByTestId("unit-access-dialog")).toHaveCount(0);
  await action(page, "un2", "unit-access-un2", true);
  await expect(page.getByTestId("unit-access-error")).toContainText(unlinked);
  await expect(page.getByTestId("unit-access-email")).toHaveValue("jorge@example.test");
  await expect(page.getByTestId("unit-access-submit")).toContainText("Reintentar");
  putStatus = 200;
  await page.getByTestId("unit-access-submit").click(); // "Reintentar"
  await expect(page.getByTestId("toast")).toContainText("Acceso creado para Casa 2");
  expect(a.calls.filter((c) => c.path === "/user/users").length).toBe(posts);
  expect(a.calls.filter((c) => c.method === "PUT").at(-1)!.body).toEqual({ identifier: "Casa 2", ownerName: "Jorge Ruiz", residentUserId: "c-new", committeeMember: false });
  // editar conserva el residentUserId
  await action(page, "un1", "unit-edit-un1", true);
  await expect(page.getByTestId("unit-form-committee")).toBeVisible();
  await page.getByTestId("unit-form-owner").fill("Lucía Pérez Gil");
  await page.getByTestId("unit-form-submit").click();
  await expect(page.getByTestId("toast").last()).toContainText("Cambios guardados");
  expect(a.calls.filter((c) => c.method === "PUT").at(-1)).toMatchObject({ path: "/board/units/un1", body: { identifier: "Casa 1", ownerName: "Lucía Pérez Gil", residentUserId: "c1", committeeMember: true } });
  await noInternals(page);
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
