// UI-CONDOMINO CO-2 (ui-op-cond.md): Reservas del condómino con la unidad del shell. Reloj 22 dic 2026 21:00 CDMX
// (en UTC ya es el 23): el mínimo de la fecha es el 22. Horarios ocupados no elegibles con el teclado; cancelar pide
// confirmación; "Mis reservas" solo de la unidad elegida.
import { expect, test } from "@playwright/test";
import { assertDodVisual } from "../fixtures/harness";
import { B1, availability, gotoCondo, openCondo, pickUnit } from "../fixtures/condo";
import { capture, noInternals } from "../fixtures/staff";

test("CO-2 (1, 2, 5): reservar — mínimo hoy en CDMX, ocupados no elegibles con el teclado, POST y Toast", async ({ page }, info) => {
  const a = await openCondo(page);
  await gotoCondo(page, "reservas");
  await expect(page.getByTestId("co-amenity-am1")).toBeVisible();
  await expect(page.getByTestId("co-amenity-am1")).toContainText("Hasta 10 personas");
  await expect(page.getByTestId("co-amenity-am1")).toContainText("Usa gorra de natación.");
  await expect(page.getByTestId("co-reservations")).toContainText("Unidad Torre A-302");
  await noInternals(page);
  await assertDodVisual(page);
  await capture(page, "cond-reservas", info.project.name);
  await page.getByTestId("co-amenity-book-am1").click();
  const form = page.getByTestId("co-res-form");
  await expect(form).toContainText("Reservar Alberca");
  await expect(page.getByTestId("co-res-date")).toHaveValue("2026-12-22");
  await expect(page.getByTestId("co-res-date")).toHaveAttribute("min", "2026-12-22");
  await expect(page.getByTestId("co-res-date")).toHaveAttribute("max", "2027-01-21");
  await expect(form).toContainText("Puedes reservar hasta el 21 ene 2027.");
  const q = a.calls.find((c) => c.path === "/board/amenities/am1/availability")!.query;
  expect(q).toContain("date=2026-12-22");
  // ocupado: deshabilitado y fuera del orden del teclado
  const busy = page.getByTestId("co-res-slot-09:00");
  await expect(busy).toContainText("09:00–10:00 · Ocupado");
  await expect(busy).toHaveAttribute("aria-disabled", "true");
  await page.getByTestId("co-res-slot-08:00").focus();
  await page.keyboard.press("Tab");
  await expect(busy).not.toBeFocused();
  await expect(page.getByTestId("co-res-slot-10:00")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("co-res-slot-10:00")).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("co-res-people").fill("12");
  await expect(form).toContainText("El máximo es 10 personas.");
  await page.getByTestId("co-res-people").fill("4");
  await page.getByTestId("co-res-note").fill("Cumpleaños");
  await assertDodVisual(page);
  await capture(page, "cond-reservas-dialog", info.project.name);
  await page.getByTestId("co-res-submit").click();
  await expect(page.getByTestId("toast")).toContainText("Reservación confirmada");
  const post = a.calls.find((c) => c.method === "POST")!;
  expect(post.path).toBe("/board/amenities/am1/reservations");
  expect(post.body).toEqual({ unitId: "000000000000000000000c01", date: "2026-12-22", startTime: "10:00", peopleCount: 4, note: "Cumpleaños" });
});

test("CO-2: día bloqueado y unidad con reservación ese día deshabilitan Confirmar; 409 con texto propio", async ({ page }) => {
  let avail: Record<string, unknown> = availability({ blocked: true, blockReason: "Navidad" });
  let postStatus = 409;
  await openCondo(page, {
    "GET /board/amenities/*/availability": (route) => route.fulfill({ json: avail }),
    "POST /board/amenities/*/reservations": (route) => route.fulfill({ status: postStatus, json: { message: "texto del servidor" } }),
  });
  await gotoCondo(page, "reservas");
  await page.getByTestId("co-amenity-book-am1").click();
  await expect(page.getByTestId("co-res-blocked")).toContainText("Alberca no está disponible ese día: Navidad.");
  await expect(page.getByTestId("co-res-submit")).toBeDisabled();
  avail = availability({ unitAlreadyReservedToday: true });
  await page.getByTestId("co-res-date").fill("2026-12-23");
  await expect(page.getByTestId("co-res-unit-has-one")).toContainText("Tu unidad ya tiene una reservación de Alberca ese día.");
  await expect(page.getByTestId("co-res-submit")).toBeDisabled();
  avail = availability();
  await page.getByTestId("co-res-date").fill("2026-12-24");
  await page.getByTestId("co-res-slot-11:00").click();
  await page.getByTestId("co-res-submit").click();
  await expect(page.getByTestId("co-res-form-error")).toContainText("Ese horario o ese día ya no está disponible. Elige otro.");
  await expect(page.getByTestId("co-res-form")).not.toContainText("texto del servidor");
  // fuera de la anticipación
  await page.getByTestId("co-res-date").fill("2027-02-01");
  await expect(page.getByTestId("co-res-form")).toContainText("Solo puedes reservar con hasta 30 días de anticipación.");
});

test("CO-2 (3, 4): Mis reservas solo de la unidad; cancelar pide confirmación; cambiar con PATCH", async ({ page }, info) => {
  const a = await openCondo(page);
  await gotoCondo(page, "reservas");
  await page.getByTestId("co-res-tab-mine").click();
  await expect(page.getByTestId("co-res-tab-mine")).toContainText("Mis reservas (1)");
  const r1 = page.getByTestId("co-res-r1");
  await expect(r1).toContainText("Alberca");
  await expect(r1).toContainText("lun 28 dic 2026 · 10:00–11:00");
  await expect(r1).toContainText("4 personas · Cumpleaños");
  await expect(page.getByTestId("co-res-status-r1")).toContainText("Confirmada");
  await expect(page.getByTestId("co-res-r9")).toHaveCount(0); // de la otra unidad
  await expect(page.getByTestId("co-res-r2")).toHaveCount(0); // plegada
  await page.getByTestId("co-mine-past-toggle").click();
  await expect(page.getByTestId("co-res-status-r2")).toContainText("Realizada");
  await expect(page.getByTestId("co-res-status-r3")).toContainText("Cancelada");
  await expect(page.getByTestId("co-res-cancel-r3")).toHaveCount(0);
  await noInternals(page);
  await assertDodVisual(page);
  await capture(page, "cond-reservas-mias", info.project.name);
  // cancelar: confirmación con la consecuencia
  await page.getByTestId("co-res-cancel-r1").click();
  const dlg = page.getByTestId("co-res-cancel-dialog");
  await expect(dlg).toContainText("¿Cancelar tu reservación?");
  await expect(dlg).toContainText("Alberca, lun 28 dic 2026 de 10:00 a 11:00. El horario quedará libre para otros vecinos.");
  expect(a.calls.filter((c) => c.path.endsWith("/cancel"))).toHaveLength(0);
  await page.getByRole("button", { name: "Volver" }).click();
  await expect(dlg).toHaveCount(0);
  await page.getByTestId("co-res-cancel-r1").click();
  await page.getByTestId("co-res-cancel-confirm").click();
  await expect(page.getByTestId("toast")).toContainText("Reservación cancelada");
  expect(a.calls.filter((c) => c.method === "PATCH").map((c) => c.path)).toEqual(["/board/reservations/r1/cancel"]);
  // cambiar: el horario propio no cuenta como ocupado; sin cambios no se puede guardar
  await page.getByTestId("co-res-edit-r1").click();
  await expect(page.getByTestId("co-res-form")).toContainText("Cambiar reservación");
  await expect(page.getByTestId("co-res-date")).toHaveValue("2026-12-28");
  await expect(page.getByTestId("co-res-slot-10:00")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("co-res-submit")).toBeDisabled();
  await page.getByTestId("co-res-people").fill("6");
  await page.getByTestId("co-res-submit").click();
  await expect(page.getByTestId("toast").last()).toContainText("Reservación actualizada");
  const patch = a.calls.filter((c) => c.method === "PATCH").at(-1)!;
  expect(patch.path).toBe("/board/reservations/r1");
  expect(patch.body).toEqual({ date: "2026-12-28", startTime: "10:00", peopleCount: 6, note: "Cumpleaños" });
  // otra unidad: sus reservas y las áreas de su condominio
  await pickUnit(page, "Casa 7");
  await page.getByTestId("co-res-tab-mine").click();
  await expect(page.getByTestId("co-res-r9")).toContainText("Asador");
  await expect(page.getByTestId("co-res-r1")).toHaveCount(0);
});

test("CO-2: errores por fuente y vacíos", async ({ page }) => {
  let fail = true;
  await openCondo(page, {
    [`GET /board/boards/${B1}/amenities`]: (route) => route.fulfill(fail ? { status: 500, json: {} } : { status: 200, json: [] }),
    "GET /board/reservations/mine": { body: [] },
  });
  await gotoCondo(page, "reservas");
  await expect(page.getByTestId("co-amenities-error")).toContainText("No pudimos cargar las áreas comunes.");
  await page.getByTestId("co-res-tab-mine").click();
  await expect(page.getByTestId("co-mine-amenities-warning")).toBeVisible();
  await expect(page.getByTestId("co-mine-empty")).toContainText("No tienes reservaciones próximas");
  fail = false;
  await page.getByTestId("co-mine-empty").getByRole("button", { name: "Reservar un área" }).click();
  await page.getByTestId("co-amenities-error").getByRole("button", { name: "Reintentar" }).click();
  await expect(page.getByTestId("co-amenities-empty")).toContainText("Tu condominio aún no tiene áreas comunes para reservar");
});
