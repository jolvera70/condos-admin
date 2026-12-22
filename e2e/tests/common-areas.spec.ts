// UI-PERSONAL V-4 (ui-op-cond.md): Áreas comunes y reservaciones del operativo y del administrador (API simulada).
import { expect, test, type Page } from "@playwright/test";
import * as d from "../fixtures/data";
import { assertDodVisual, fixClock, login, mockApi, type ApiMap } from "../fixtures/harness";
import { NOW, T, adminQs, capture, gotoOperator, noInternals, staffApi } from "../fixtures/staff";

async function open(page: Page, role: d.Role, url: string | null, over: ApiMap = {}, clock = NOW) {
  await fixClock(page, clock);
  await login(page, role);
  const a = staffApi(role, over);
  const res = await mockApi(page, a.map);
  if (url) await page.goto(url);
  else await gotoOperator(page, "/reservas", /Reservas$/);
  return { ...a, ...res };
}
const mobile = (page: Page) => (page.viewportSize()?.width ?? 1366) < 768;
const resGets = (calls: { method: string; path: string; query: string }[]) => calls.filter((c) => c.method === "GET" && c.path === `/board/boards/${T}/reservations`);

test("V-4 (1, 2, 3, 7): operativo — 'Hoy' en CDMX en una sola petición, tope de 92 días, cancelar con confirmación, sin ids", async ({ page }, info) => {
  const a = await open(page, "OPERATIVO", null, {}, "2026-12-23T02:00:00Z"); // 22 dic 2026 20:00 CDMX
  await expect(page.getByTestId("reservations-table")).toBeVisible();
  expect(resGets(a.calls)[0].query).toBe("?from=2026-12-22&to=2026-12-28");
  await page.getByTestId("reservations-period").selectOption("today");
  await expect.poll(() => resGets(a.calls).length).toBe(2);
  expect(resGets(a.calls)[1].query).toBe("?from=2026-12-22&to=2026-12-22");
  expect(a.calls.filter((c) => c.path.startsWith("/board/amenities/"))).toHaveLength(0); // nada área por área
  const table = page.getByTestId("reservations-table");
  await expect(table).toContainText("Alberca");
  await expect(table).toContainText("Casa 1");
  if (!mobile(page)) await expect(table).toContainText("Cumpleaños");
  // 2: rango personalizado > 92 días no se pide
  await page.getByTestId("reservations-period").selectOption("custom");
  await page.getByTestId("reservations-from").fill("2026-12-01");
  await page.getByTestId("reservations-to").fill("2027-03-10");
  await expect(page.getByTestId("op-reservations")).toContainText("Elige un periodo de hasta 3 meses.");
  const n = resGets(a.calls).length;
  await page.waitForTimeout(300);
  expect(resGets(a.calls).filter((c) => c.query.includes("2027-03-10"))).toHaveLength(0);
  expect(resGets(a.calls).length).toBe(n);
  await page.getByTestId("reservations-period").selectOption("next7");
  // desconocida sin id, cancelada con su badge
  await page.getByTestId("reservations-status").selectOption("all");
  await expect(table).toContainText("Unidad no encontrada");
  await expect(page.getByTestId("reservation-status-r3").or(table.getByText("Cancelada")).first()).toBeVisible();
  await page.getByTestId("reservations-status").selectOption("confirmed");
  await noInternals(page);
  await assertDodVisual(page);
  await capture(page, "op-reservas", info.project.name);
  // 3: cancelar con confirmación
  if (mobile(page)) await page.getByTestId("reservations-table-row-r1").click();
  await page.getByTestId("reservation-cancel-r1").click();
  await expect(page.getByTestId("reservation-cancel-dialog")).toContainText("¿Cancelar la reservación de Casa 1?");
  await expect(page.getByTestId("reservation-cancel-dialog")).toContainText("Alberca, 22 dic 2026 de 10:00 a 11:00. El horario quedará libre para otras unidades.");
  expect(a.calls.filter((c) => c.method === "PATCH")).toHaveLength(0);
  await page.getByTestId("reservation-cancel-confirm").click();
  await expect(page.getByTestId("toast")).toContainText("Reservación cancelada");
  expect(a.calls.filter((c) => c.method === "PATCH").map((c) => c.path)).toEqual(["/board/reservations/r1/cancel"]);
  await page.getByTestId("reservations-status").selectOption("cancelled");
  await expect(table).toContainText("Cancelada");
  // 7 + OC-7: pestaña Áreas, "Ver reservaciones" con el filtro puesto; el operativo crea pero no edita ni desactiva
  await page.getByTestId("common-tab-amenities").click();
  await expect(page.getByTestId("amenity-am1")).toContainText("08:00–20:00 · bloques de 1 h");
  await expect(page.getByTestId("amenity-am1")).toContainText("2 fechas bloqueadas");
  await expect(page.getByTestId("amenity-am3")).toHaveCount(0);
  await expect(page.getByTestId("amenity-menu-am1")).toHaveCount(0);
  await expect(page.getByTestId("amenities-tab-inactive")).toHaveCount(0);
  await expect(page.getByTestId("amenity-create")).toBeVisible();
  await page.getByTestId("amenity-reservations-am2").click();
  await expect(page.getByTestId("reservations-amenity")).toHaveValue("am2");
});

test("V-4 (4): el formulario bloquea horas inválidas y crea el área con el contrato de siempre", async ({ page }) => {
  const a = await open(page, "OPERATIVO", null);
  await page.getByTestId("common-tab-amenities").click();
  await page.getByTestId("amenity-create").click();
  await page.getByTestId("amenity-form-name").fill("Asadores");
  await page.getByTestId("amenity-form-open").fill("25:00");
  await page.getByTestId("amenity-form-close").fill("20:00");
  await page.getByTestId("amenity-form-submit").click();
  await expect(page.getByTestId("amenity-form")).toContainText("Escribe una hora válida (HH:MM).");
  await page.getByTestId("amenity-form-open").fill("21:00");
  await expect(page.getByTestId("amenity-form")).toContainText("La hora de cierre debe ser posterior a la de apertura.");
  await page.getByTestId("amenity-form-maxPeople").fill("0");
  await expect(page.getByTestId("amenity-form")).toContainText("Escribe un número entero mayor que 0.");
  expect(a.calls.filter((c) => c.method === "POST")).toHaveLength(0);
  await page.getByTestId("amenity-form-open").fill("0900");
  await expect(page.getByTestId("amenity-form-open")).toHaveValue("09:00");
  await page.getByTestId("amenity-form-maxPeople").fill("12");
  await page.getByTestId("amenity-form-slot").selectOption("120");
  await page.getByTestId("amenity-form-submit").click();
  await expect(page.getByTestId("toast")).toContainText("Área común creada");
  expect(a.calls.find((c) => c.method === "POST")).toMatchObject({ path: `/board/boards/${T}/amenities`, body: {
    name: "Asadores", openTime: "09:00", closeTime: "20:00", slotDurationMinutes: 120, maxPeoplePerReservation: 12, maxReservationsPerUnitPerDay: 1,
  } });
});

test("V-4 (5, 8): administrador — Desactivar con confirmación pasa a Desactivadas; editar conserva bloqueos", async ({ page }, info) => {
  const a = await open(page, "ADMINISTRADOR", `/board-amenities?${adminQs()}`);
  await expect(page.getByTestId("admin-common-areas")).toContainText("Condominios");
  await expect(page.getByTestId("amenities-tab-inactive")).toContainText("Desactivadas (1)");
  await assertDodVisual(page);
  await capture(page, "admin-board-amenities", info.project.name);
  if (mobile(page)) expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByTestId("amenity-menu-am2").click();
  await page.getByTestId("amenity-deactivate-am2").click();
  await expect(page.getByTestId("amenity-deactivate-dialog")).toContainText("¿Desactivar Salón de fiestas?");
  await expect(page.getByTestId("amenity-deactivate-dialog")).toContainText("Las reservaciones que ya existen no se cancelan.");
  await page.getByTestId("amenity-deactivate-confirm").click();
  await expect(page.getByTestId("toast")).toContainText("Área desactivada");
  expect(a.calls.find((c) => c.method === "PATCH")).toMatchObject({ path: "/board/amenities/am2/status", body: { status: "INACTIVE" } });
  await expect(page.getByTestId("amenities-tab-inactive")).toContainText("Desactivadas (2)");
  // editar: el Dialog cabe a 390 px y el PUT conserva las fechas bloqueadas
  await page.getByTestId("amenity-menu-am1").click();
  await page.getByTestId("amenity-edit-am1").click();
  await expect(page.getByTestId("amenity-form-name")).toHaveValue("Alberca");
  if (mobile(page)) expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByTestId("amenity-form-maxPeople").fill("12");
  await page.getByTestId("amenity-form-submit").click();
  await expect(page.getByTestId("toast").last()).toContainText("Cambios guardados");
  const put = a.calls.find((c) => c.method === "PUT")!;
  expect(put.path).toBe("/board/amenities/am1");
  expect(put.body.maxPeoplePerReservation).toBe(12);
  expect(put.body.blockedDates).toEqual([{ date: "2026-12-25", reason: "Navidad" }, { date: "2027-01-01", reason: "Año nuevo" }]);
  await noInternals(page);
});

test("V-4 (6) / OC-9: board-reservations redirige a Áreas comunes › Reservaciones con el área elegida", async ({ page }) => {
  await open(page, "ADMINISTRADOR", `/board-reservations?${adminQs()}&amenityId=am1`);
  await expect(page).toHaveURL(/board-amenities/);
  await expect(page.getByTestId("reservations-amenity")).toHaveValue("am1");
  await expect(page.getByTestId("common-tab-reservations")).toHaveAttribute("aria-selected", "true");
});

test("V-4: si fallan las unidades, aviso con Reintentar y la columna muestra —", async ({ page }) => {
  await open(page, "OPERATIVO", null, { [`GET /board/boards/${T}/units`]: { status: 500, body: {} } });
  await expect(page.getByTestId("reservations-units-warning")).toContainText("No pudimos cargar los nombres de las unidades.");
  await expect(page.getByTestId("reservations-table")).not.toContainText("Casa 1");
});
