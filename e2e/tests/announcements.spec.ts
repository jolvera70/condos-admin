// UI-PERSONAL V-2 (ui-op-cond.md): Comunicados del operativo y del administrador con la API simulada.
// (El mode="condomino" se prueba en el PR 2.)
import { expect, test, type Page } from "@playwright/test";
import * as d from "../fixtures/data";
import { assertDodVisual, fixClock, login, mockApi, type ApiMap } from "../fixtures/harness";
import { A, NOW, T, adminQs, capture, gotoOperator, noInternals, pickBoard, staffApi } from "../fixtures/staff";

async function open(page: Page, role: d.Role, url: string | null, over: ApiMap = {}) {
  await fixClock(page, NOW);
  await login(page, role);
  const a = staffApi(role, over);
  const res = await mockApi(page, a.map);
  if (url) await page.goto(url);
  else await gotoOperator(page, "/operativo/comunicados"); // S11-04 (ARQ-60): URL directa, sin chocar con la del condómino
  return { ...a, ...res };
}
const gets = (calls: { method: string; path: string; query: string }[], board = T) => calls.filter((c) => c.method === "GET" && c.path === `/board/boards/${board}/announcements`);

test("V-2 (1, 3, 5, 7): operativo — editar en Dialog con PATCH, sin Archivar ni Archivados, cuerpo en 4 líneas con Ver más", async ({ page }, info) => {
  const a = await open(page, "OPERATIVO", null);
  await expect(page.getByTestId("announcement-an1")).toBeVisible();
  await expect(page.getByTestId("op-announcements")).toBeVisible(); // S11-04: URL directa del operativo
  await expect(page.getByTestId("co-announcements")).toHaveCount(0);
  expect(gets(a.calls)[0].query).toBe(""); // sin includeArchived
  await expect(page.getByTestId("announcement-an3")).toHaveCount(0);
  await expect(page.getByTestId("announcements-tab-archived")).toHaveCount(0);
  await expect(page.getByTestId("announcement-archive-an1")).toHaveCount(0);
  await expect(page.getByTestId("announcement-an1")).toContainText("Publicado el 20 dic 2026");
  await expect(page.getByTestId("announcement-file-an1")).toContainText("aviso-corte.pdf");
  // 10 líneas → 4 visibles y "Ver más"
  const body = page.getByTestId("announcement-body-an1");
  const h4 = (await body.boundingBox())!.height;
  await page.getByTestId("announcement-more-an1").click();
  const h10 = (await body.boundingBox())!.height;
  expect(h10).toBeGreaterThan(h4 * 2);
  await expect(page.getByTestId("announcement-more-an1")).toContainText("Ver menos");
  await noInternals(page);
  await assertDodVisual(page);
  await capture(page, "op-comunicados", info.project.name);
  // editar: Dialog con los datos y PATCH; "Guardar cambios" deshabilitado sin cambios
  await page.getByTestId("announcement-edit-an2").click();
  await expect(page.getByTestId("announcement-form")).toContainText("Editar comunicado");
  await expect(page.getByTestId("announcement-form-title")).toHaveValue("Posada navideña");
  await expect(page.getByTestId("announcement-form-submit")).toBeDisabled();
  await expect(page.getByTestId("announcement-form")).toContainText("Los condóminos verán la versión actualizada.");
  await page.getByTestId("announcement-form-title").fill("Posada navideña 2026");
  await page.getByTestId("announcement-form-submit").click();
  await expect(page.getByTestId("toast")).toContainText("Cambios guardados");
  const patch = a.calls.find((c) => c.method === "PATCH")!;
  expect(patch.path).toBe("/board/announcements/an2");
  expect(patch.body).toEqual({ title: "Posada navideña 2026", body: "Los esperamos en el salón de fiestas." });
  // crear: el formulario arranca vacío (nunca queda en un "modo edición" escondido) y pide mensaje o archivo
  await page.getByTestId("announcement-create").click();
  await expect(page.getByTestId("announcement-form")).toContainText("Nuevo comunicado");
  await expect(page.getByTestId("announcement-form-title")).toHaveValue("");
  await page.getByTestId("announcement-form-title").fill("Fumigación");
  await page.getByTestId("announcement-form-submit").click();
  await expect(page.getByTestId("announcement-form")).toContainText("Escribe un mensaje o adjunta un archivo.");
  expect(a.calls.filter((c) => c.method === "POST")).toHaveLength(0);
  await page.getByTestId("announcement-form-body").fill("El lunes a las 9:00.");
  await page.getByTestId("announcement-form-submit").click();
  await expect(page.getByTestId("toast").last()).toContainText("Comunicado publicado");
  expect(a.calls.find((c) => c.method === "POST")!.body).toEqual({ title: "Fumigación", body: "El lunes a las 9:00." });
});

test("V-2 (6): operativo en un condominio sin tareas — adjuntar deshabilitado con el motivo y adjuntos con candado", async ({ page }) => {
  await open(page, "OPERATIVO", null, { [`GET /board/boards/${A}/announcements`]: { body: [{ id: "anA", title: "Aviso A", body: "x", status: "ACTIVE", createdAt: "2026-12-21T15:00:00Z", attachmentFileId: "orgs/x/announcement/a.pdf", attachmentFileName: "a.pdf" }] } });
  await expect(page.getByTestId("announcement-an1")).toBeVisible();
  await pickBoard(page, A);
  await expect(page.getByTestId("op-files-scope-banner")).toBeVisible();
  await expect(page.getByTestId("announcement-file-anA")).toHaveAttribute("aria-label", "a.pdf (sin acceso)");
  await page.getByTestId("announcement-create").click();
  await expect(page.getByTestId("announcement-attachment-pick")).toBeDisabled();
});

test("V-2 (2): administrador — Archivar pide confirmación y pasa a Archivados sin volver a pedir la lista", async ({ page }, info) => {
  const a = await open(page, "ADMINISTRADOR", `/board-announcements?${adminQs()}`);
  await expect(page.getByTestId("announcements-tab-archived")).toContainText("Archivados (1)");
  expect(gets(a.calls)[0].query).toBe("?includeArchived=true");
  await assertDodVisual(page);
  await capture(page, "admin-board-announcements", info.project.name);
  const n = gets(a.calls).length;
  await page.getByTestId("announcement-menu-an2").click();
  await page.getByTestId("announcement-archive-an2").click();
  await expect(page.getByTestId("announcement-archive-dialog")).toContainText("¿Archivar “Posada navideña”?");
  expect(a.calls.filter((c) => c.method === "PATCH")).toHaveLength(0);
  await page.getByTestId("announcement-archive-confirm").click();
  await expect(page.getByTestId("toast")).toContainText("Comunicado archivado");
  expect(a.calls.filter((c) => c.method === "PATCH").map((c) => c.path)).toEqual(["/board/announcements/an2/archive"]);
  await expect(page.getByTestId("announcements-tab-archived")).toContainText("Archivados (2)");
  expect(gets(a.calls).length).toBe(n);
  await page.getByTestId("announcements-tab-archived").click();
  await expect(page.getByTestId("announcement-an2")).toContainText("Archivado");
  await expect(page.getByTestId("announcement-menu-an2")).toHaveCount(0);
  await noInternals(page);
});

test("V-2: error con Reintentar (no lista vacía) y 403 del supervisor (OC-10)", async ({ page }) => {
  let fail = true;
  await open(page, "ADMINISTRADOR", `/board-announcements?${adminQs()}`, { [`GET /board/boards/${T}/announcements`]: (route) => route.fulfill(fail ? { status: 500, json: {} } : { json: [] }) });
  await expect(page.getByTestId("announcements-error")).toContainText("No pudimos cargar los comunicados.");
  fail = false;
  await page.getByRole("button", { name: "Reintentar" }).click();
  await expect(page.getByTestId("announcements-empty")).toContainText("Aún no hay comunicados en Torres del Sol");
  await page.unroute("**/condos/api/**");
  await mockApi(page, staffApi("SUPERVISOR", { [`GET /board/boards/${A}/announcements`]: { status: 403, body: {} } }).map);
  await page.goto(`/board-announcements?${adminQs(A, "Arboledas")}`);
  await expect(page.getByTestId("admin-board-forbidden")).toBeVisible();
});
