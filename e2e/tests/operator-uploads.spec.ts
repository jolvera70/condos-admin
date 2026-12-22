// e2e/tests/operator-uploads.spec.ts — S9-REV-03 (S9-06): el OPERATIVO que sube un archivo a un condominio donde no
// tiene tareas recibe 403 del servidor; la pantalla lo explica con un Toast en vez del error genérico.
import { expect, test, type Page } from "@playwright/test";
import * as d from "../fixtures/data";
import { login, mockApi, type ApiMap } from "../fixtures/harness";

const MSG = "Solo puedes subir archivos a condominios donde tienes tareas asignadas.";

function operatorApi(over: ApiMap = {}): ApiMap {
  return {
    "/auth/me": { body: d.me("OPERATIVO") },
    "/board/boards": { body: { content: d.boards } },
    "/billing/boards/*/expenses": { body: { content: [] } },
    "/board/boards/*/announcements": { body: [] },
    ...over,
  };
}

async function pick(page: Page, testId: string) {
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByTestId(testId).click()]);
  await chooser.setFiles({ name: "recibo.png", mimeType: "image/png", buffer: d.PNG_1PX });
}

async function open(page: Page, path: string, nav: string | null, create: string | null) {
  await page.goto(path);
  if (nav) {
    await expect(page.getByTestId("op-expenses")).toBeVisible(); // ya cargó el shell del operativo
    const menu = page.getByTestId("topbar-menu");
    if (await menu.isVisible()) await menu.click(); // 390 px: la navegación vive en el cajón
    await page.getByRole("link", { name: nav }).first().click();
  }
  // UI-PERSONAL: el formulario vive en un Dialog que se abre con la primaria de la pantalla.
  if (create) await page.getByTestId(create).click();
}

for (const s of [
  { name: "Egresos", path: "/egresos", nav: null as string | null, create: "expense-create" as string | null, button: "expense-receipt-pick",
    generic: "No pudimos subir el archivo", badType: "Ese tipo de archivo no se acepta. Usa JPG, PNG, WEBP o PDF." },
  // "/comunicados" también existe en el grupo del condómino: se entra por la navegación del operativo.
  { name: "Comunicados", path: "/egresos", nav: "Comunicados", create: "announcement-create" as string | null, button: "announcement-attachment-pick",
    generic: "No pudimos subir el archivo", badType: "Ese tipo de archivo no se acepta. Usa JPG, PNG, WEBP o PDF." },
]) {
  test(`${s.name}: 403 al subir → Toast con el motivo, sin el error genérico`, async ({ page }) => {
    await login(page, "OPERATIVO");
    const posts: string[] = [];
    await mockApi(page, operatorApi({
      "POST /files": (route) => { posts.push(route.request().url()); return route.fulfill({ status: 403, json: { error: "forbidden" } }); },
    }));
    await open(page, s.path, s.nav, s.create);
    await expect(page.getByTestId(s.button)).toBeVisible();
    await pick(page, s.button);

    await expect(page.getByTestId("toast")).toContainText(MSG);
    expect(posts).toHaveLength(1);
    await expect(page.getByText(s.generic)).toHaveCount(0);
    await expect(page.getByText("No tienes permiso para subir este archivo.")).toHaveCount(0);
  });

  test(`${s.name}: otros errores de subida conservan su mensaje (sin Toast de tareas)`, async ({ page }) => {
    await login(page, "OPERATIVO");
    await mockApi(page, operatorApi({ "POST /files": { status: 400, body: { error: "bad_type" } } }));
    await open(page, s.path, s.nav, s.create);
    await pick(page, s.button);

    await expect(page.getByText(s.badType, { exact: false })).toBeVisible();
    await expect(page.getByText(MSG)).toHaveCount(0);
  });
}
