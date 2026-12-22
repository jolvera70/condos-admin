// UI-PERSONAL OP-2 (ui-op-cond.md): Incidencias del operativo con la API simulada.
import { expect, test, type Page } from "@playwright/test";
import * as d from "../fixtures/data";
import { assertDodVisual, fixClock, login, mockApi, type ApiMap } from "../fixtures/harness";
import { NOW, T, capture, gotoOperator, noInternals, staffApi } from "../fixtures/staff";

async function open(page: Page, over: ApiMap = {}) {
  await fixClock(page, NOW);
  await login(page, "OPERATIVO");
  const a = staffApi("OPERATIVO", over);
  const res = await mockApi(page, a.map);
  await gotoOperator(page, "/incidencias", /Incidencias$/);
  await expect(page.getByTestId("op-incidents")).toBeVisible();
  return { ...a, ...res };
}
const mobile = (page: Page) => (page.viewportSize()?.width ?? 1366) < 768;

test("OP-2 (1, 2, 4, 5, 6): estados en español, sin ids, asignar a 'Yo' baja el conteo", async ({ page }, info) => {
  const a = await open(page);
  await expect(page.getByTestId("op-incidents-tab-unassigned")).toContainText("Sin asignar (2)");
  const table = page.getByTestId("op-incidents-table");
  await expect(table).toContainText("Fuga en la cisterna");
  await expect(table).toContainText("Pendiente");
  await expect(table).toContainText("En curso");
  await expect(table).not.toContainText("Revisar portón"); // asignada
  await expect(table).not.toContainText("Pintar barandal"); // terminada
  if (!mobile(page)) {
    await expect(table).toContainText("Lucía Pérez");
    await expect(table).toContainText("Usuario sin nombre");
  } else {
    expect((await page.getByTestId("op-incident-card-t1").boundingBox())!.height).toBeGreaterThanOrEqual(72);
  }
  const text = await page.locator("body").innerText();
  expect(text).not.toMatch(/Abierta|En progreso|\d{1,2}:\d{2}:\d{2}/);
  await noInternals(page);
  await assertDodVisual(page);
  await capture(page, "op-incidencias", info.project.name);
  // Asignar a "Yo"
  if (mobile(page)) await page.getByTestId("op-incident-card-t1").click();
  else await page.getByTestId("op-incident-assign-t1").click();
  await expect(page.getByTestId("op-incident-assign-dialog")).toContainText("Asignar “Fuga en la cisterna”");
  await expect(page.getByTestId("op-incident-assign-who")).toHaveValue(d.LUIS);
  await page.getByTestId("op-incident-assign-confirm").click();
  await expect(page.getByTestId("toast")).toContainText("Asignada a ti");
  const put = a.calls.find((c) => c.method === "PUT")!;
  expect(put.path).toBe("/board/tasks/t1");
  expect(put.body).toEqual({ title: "Fuga en la cisterna", description: "Cuarto de máquinas.", assigneeId: d.LUIS });
  await expect(page.getByTestId("op-incidents-tab-unassigned")).toContainText("Sin asignar (1)");
  // Reportadas por mí: condominio por nombre y el link a Mis tareas en la asignada a mí
  await page.getByTestId("op-incidents-tab-mine").click();
  await expect(page.getByTestId("op-incidents-mine-table")).toContainText("Arboledas");
  if (!mobile(page)) await expect(page.getByTestId("op-incident-open-t4")).toBeVisible();
});

test("OP-2 (3): un 500 en las tareas del condominio solo afecta a 'Sin asignar'; reportar crea la tarea", async ({ page }) => {
  const a = await open(page, { [`GET /board/boards/${T}/tasks`]: { status: 500, body: {} } });
  await expect(page.getByTestId("op-incidents-error")).toContainText("No pudimos cargar las incidencias.");
  await page.getByTestId("op-incidents-tab-mine").click();
  await expect(page.getByTestId("op-incidents-mine-table")).toContainText("Revisar portón eléctrico");
  await page.getByTestId("op-incident-create").click();
  await expect(page.getByTestId("op-incident-form")).toContainText("Condominio: Torres del Sol");
  await page.getByTestId("op-incident-form-title").fill("ab");
  await page.getByTestId("op-incident-form-submit").click();
  await expect(page.getByTestId("op-incident-form")).toContainText("Escribe el título (al menos 3 caracteres).");
  await page.getByTestId("op-incident-form-title").fill("Puerta del gimnasio");
  await page.getByTestId("op-incident-form-assignee").selectOption("u-op2");
  await page.getByTestId("op-incident-form-submit").click();
  await expect(page.getByTestId("toast")).toContainText("Incidencia reportada");
  expect(a.calls.find((c) => c.method === "POST")).toMatchObject({ path: `/board/boards/${T}/tasks`, body: { title: "Puerta del gimnasio", assigneeId: "u-op2" } });
});
