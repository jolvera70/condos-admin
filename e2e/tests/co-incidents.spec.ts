// UI-CONDOMINO CO-1 (ui-op-cond.md): Incidencias del condómino con la unidad del shell, pestañas Abiertas / Cerradas,
// detalle con fotos, reportar con fotos (si falla una, el reporte existe y la foto se reintenta) y editar.
import { expect, test } from "@playwright/test";
import * as d from "../fixtures/data";
import { assertDodVisual } from "../fixtures/harness";
import { B1, U1, gotoCondo, openCondo, pickUnit } from "../fixtures/condo";
import { capture, noInternals } from "../fixtures/staff";

const png = (name: string) => ({ name, mimeType: "image/png", buffer: d.PNG_1PX });

test("CO-1 (1, 2, 5): solo las del condominio de la unidad, estados en español con ícono, sin selector local", async ({ page }, info) => {
  const a = await openCondo(page);
  await gotoCondo(page, "incidencias");
  await expect(page.getByTestId("co-incident-i1")).toBeVisible();
  expect(a.calls.find((c) => c.path === "/board/tasks")!.query).toContain("reportedBy=me");
  expect(a.calls.find((c) => c.path === "/board/tasks")!.query).toContain(`boardId=${B1}`); // S11-02: filtro en el servidor
  await expect(page.getByTestId("co-incidents-tab-open")).toContainText("Abiertas (2)");
  await expect(page.getByTestId("co-incidents-tab-closed")).toContainText("Cerradas (2)");
  await expect(page.getByTestId("co-incident-status-i1")).toContainText("Recibida");
  await expect(page.getByTestId("co-incident-status-i2")).toContainText("En atención");
  await expect(page.getByTestId("co-incident-i1")).toContainText("Reportada hace 12 horas");
  await expect(page.getByTestId("co-incident-i5")).toHaveCount(0); // de Arboledas
  await expect(page.getByTestId("co-incidents")).toContainText("Unidad Torre A-302");
  await expect(page.locator("select")).toHaveCount(0);
  await noInternals(page);
  await assertDodVisual(page);
  await capture(page, "cond-incidencias", info.project.name);
  await page.getByTestId("co-incidents-tab-closed").click();
  await expect(page.getByTestId("co-incident-status-i3")).toContainText("Resuelta");
  await expect(page.getByTestId("co-incident-i1")).toHaveCount(0);
  await page.getByTestId("co-incidents-tab-open").click();
  await pickUnit(page, "Casa 7");
  await expect(page.getByTestId("co-incident-i5")).toBeVisible();
  await expect(page.getByTestId("co-incident-i1")).toHaveCount(0);
});

test("CO-1 (6): detalle con fotos y visor; editar título y detalles con PUT", async ({ page }) => {
  const a = await openCondo(page);
  await gotoCondo(page, "incidencias");
  await page.getByTestId("co-incident-i1").click();
  const detail = page.getByTestId("co-incident-detail");
  await expect(detail).toContainText("Pasillo del piso 3, junto al elevador.");
  await expect(detail).toContainText("Te avisaremos aquí cuando la administración la atienda.");
  await page.getByTestId("co-incident-detail-photo-ev1").click();
  await expect(page.getByTestId("evidence-viewer")).toBeVisible();
  await page.getByTestId("evidence-viewer-close").click();
  await expect(detail).toBeVisible();
  await assertDodVisual(page);
  await page.getByTestId("co-incident-edit").click();
  const form = page.getByTestId("co-incident-form");
  await expect(form).toContainText("Editar incidencia");
  await expect(page.getByTestId("co-incident-form-submit")).toBeDisabled();
  await page.getByTestId("co-incident-form-title").fill("Se fundió la luz del pasillo 3");
  await assertDodVisual(page);
  await page.getByTestId("co-incident-form-submit").click();
  await expect(page.getByTestId("toast")).toContainText("Cambios guardados");
  const put = a.calls.find((c) => c.method === "PUT")!;
  expect(put.path).toBe("/board/tasks/i1");
  expect(put.body).toEqual({ title: "Se fundió la luz del pasillo 3", description: "Pasillo del piso 3, junto al elevador." });
  // una cerrada no ofrece editar
  await page.getByTestId("co-incidents-tab-closed").click();
  await page.getByTestId("co-incident-i3").click();
  await expect(page.getByTestId("co-incident-detail")).toContainText("Sin detalles.");
  await expect(page.getByTestId("co-incident-edit")).toHaveCount(0);
});

test("CO-1 (4): reportar con 2 fotos; si falla una, el reporte existe y la foto se reintenta", async ({ page }) => {
  let completes = 0;
  const a = await openCondo(page, {
    "POST /board/*/tasks/*/attachments/complete": (route) => {
      completes++;
      return completes === 2 ? route.fulfill({ status: 500, json: {} })
        : route.fulfill({ status: 200, json: { id: `ev${completes}`, key: "k", contentType: "image/png", size: 68 } });
    },
  });
  await gotoCondo(page, "incidencias");
  await page.getByTestId("co-incident-create").click();
  const form = page.getByTestId("co-incident-form");
  await page.getByTestId("co-incident-form-submit").click();
  await expect(form).toContainText("Escribe qué pasa.");
  await page.getByTestId("co-incident-form-title").fill("Se fundió la luz");
  await page.getByTestId("co-incident-form-details").fill("Pasillo del piso 2.");
  for (const n of ["uno.png", "dos.png"]) {
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByTestId("co-incident-photo-add").click()]);
    await chooser.setFiles(png(n));
  }
  await expect(page.getByTestId("co-incident-photo-1")).toBeVisible();
  await assertDodVisual(page);
  await page.getByTestId("co-incident-form-submit").click();
  await expect(page.getByTestId("toast")).toContainText("Incidencia reportada");
  await expect(page.getByTestId("co-incident-photos-failed")).toContainText("una foto no se pudo subir");
  const post = a.calls.find((c) => c.method === "POST" && c.path === `/board/boards/${B1}/tasks`)!;
  expect(post.body).toEqual({ title: "Se fundió la luz", description: "Pasillo del piso 2.", unitId: U1 }); // S11-03
  await expect(form).toContainText("No se pudo subir");
  await form.getByRole("button", { name: /Reintentar subir dos\.png/ }).click();
  await expect(page.getByTestId("co-incident-photos-done")).toBeVisible();
  // S10-05 (S10-REV-07): el contador lo incrementa la ruta simulada; se espera a que llegue a 3
  await expect.poll(() => completes).toBe(3);
  await page.getByTestId("co-incident-form-finish").click();
  await expect(form).toHaveCount(0);
});

test("CO-1 (3): un 500 muestra el error, no el vacío; vacío con acción", async ({ page }) => {
  let fail = true;
  await openCondo(page, { "GET /board/tasks": (route) => route.fulfill(fail ? { status: 500, json: {} } : { status: 200, json: { content: [] } }) });
  await gotoCondo(page, "incidencias");
  await expect(page.getByTestId("co-incidents-error")).toContainText("No pudimos cargar tus reportes.");
  await expect(page.getByTestId("co-incidents-empty")).toHaveCount(0);
  fail = false;
  await page.getByTestId("co-incidents-error").getByRole("button", { name: "Reintentar" }).click();
  await expect(page.getByTestId("co-incidents-empty")).toContainText("No tienes incidencias abiertas");
  await page.getByTestId("co-incidents-empty").getByRole("button", { name: "Reportar incidencia" }).click();
  await expect(page.getByTestId("co-incident-form")).toBeVisible();
});
