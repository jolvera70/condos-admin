// UI-CONDOMINO CO-3 (ui-op-cond.md, V-2 en modo condómino): una sola petición, la del condominio de la unidad elegida;
// "Nuevo" en los de 7 días o menos; cuerpo en 6 líneas con "Ver más"; un 500 se ve como error, no como lista vacía.
import { expect, test } from "@playwright/test";
import { assertDodVisual } from "../fixtures/harness";
import { B1, B2, gotoCondo, openCondo, pickUnit } from "../fixtures/condo";
import { capture, noInternals } from "../fixtures/staff";

const gets = (calls: { method: string; path: string; query: string }[]) => calls.filter((c) => c.method === "GET" && /\/announcements$/.test(c.path));

test("CO-3 / V-2 (4, 5): una petición del condominio de la unidad, Nuevo a 3 días, 6 líneas con Ver más, sin acciones", async ({ page }, info) => {
  const a = await openCondo(page);
  await gotoCondo(page, "comunicados");
  await expect(page.getByTestId("announcement-an1")).toBeVisible();
  const before = gets(a.calls).length;
  // (Inicio también pide los comunicados para su tarjeta: se cuentan solo los de esta pantalla)
  expect(new Set(gets(a.calls).map((c) => c.path))).toEqual(new Set([`/board/boards/${B1}/announcements`]));
  expect(gets(a.calls).every((c) => c.query === "")).toBe(true); // sin includeArchived
  await expect(page.getByTestId("co-announcements")).toContainText("Unidad Torre A-302");
  await expect(page.getByTestId("announcement-an1")).toContainText("Nuevo"); // hace 3 días
  await expect(page.getByTestId("announcement-an2")).not.toContainText("Nuevo"); // hace 3 semanas
  await expect(page.getByTestId("announcement-an1")).toContainText("Publicado el 19 dic 2026");
  await expect(page.getByTestId("announcement-file-an1")).toContainText("aviso-corte.pdf");
  await expect(page.getByTestId("announcement-create")).toHaveCount(0);
  await expect(page.getByTestId("announcement-edit-an1")).toHaveCount(0);
  const body = page.getByTestId("announcement-body-an1");
  const h6 = (await body.boundingBox())!.height;
  await page.getByTestId("announcement-more-an1").click();
  expect((await body.boundingBox())!.height).toBeGreaterThan(h6 * 1.4);
  await page.getByTestId("announcement-more-an1").click();
  await noInternals(page);
  await assertDodVisual(page);
  await capture(page, "cond-comunicados", info.project.name);
  // cambiar la unidad pide solo el condominio nuevo y ya no muestra los del anterior
  await pickUnit(page, "Casa 7");
  await expect(page.getByTestId("announcement-an9")).toBeVisible();
  await expect(page.getByTestId("announcement-an1")).toHaveCount(0);
  expect(gets(a.calls).slice(before).map((c) => c.path)).toEqual([`/board/boards/${B2}/announcements`]);
});

test("CO-3 / V-2 (4): un 500 muestra announcements-error y Reintentar; vacío propio del condómino", async ({ page }) => {
  let fail = true;
  await openCondo(page, {
    [`GET /board/boards/${B1}/announcements`]: (route) => route.fulfill(fail ? { status: 500, json: {} } : { status: 200, json: [] }),
  });
  await gotoCondo(page, "comunicados");
  await expect(page.getByTestId("announcements-error")).toContainText("No pudimos cargar los comunicados.");
  await expect(page.getByTestId("announcements-empty")).toHaveCount(0);
  fail = false;
  await page.getByTestId("announcements-error").getByRole("button", { name: "Reintentar" }).click();
  await expect(page.getByTestId("announcements-empty")).toContainText("Aún no hay comunicados");
  await expect(page.getByTestId("announcements-empty")).toContainText("Aquí verás los avisos que publique la administración.");
});

// S11-04 (ARQ-60): las URLs ya no chocan: `/comunicados` es la del condómino y `/operativo/comunicados` la del operativo.
test("S11-04: /comunicados abierto directo es la del condómino", async ({ page }) => {
  await openCondo(page);
  await page.goto("/comunicados");
  await expect(page.getByTestId("co-announcements")).toBeVisible();
  await expect(page.getByTestId("op-announcements")).toHaveCount(0);
});
