// S3-04: captura de datos de pago (D8) con los vectores de CLABE de QA.
import { expect, test } from "@playwright/test";
import * as d from "../fixtures/data";
import { assertDodVisual, login, mockApi } from "../fixtures/harness";

const url = `/board-payment-info?boardId=${d.BOARD}&orgId=${d.ORG}&boardName=Ejemplo`;

test("QA-S3-04l: CLABE inválida (DV, longitud, Unicode) → error en línea y Guardar deshabilitado; válida → banco detectado", async ({ page }) => {
  await login(page, "ADMINISTRADOR");
  const { log } = await mockApi(page, {
    "/auth/me": { body: d.me("ADMINISTRADOR") },
    "GET /board/boards/*/payment-info": { body: d.paymentInfoEmpty },
    "PUT /board/boards/*/payment-info": { body: d.paymentInfo },
  });
  await page.goto(url);
  const clabe = page.getByTestId("payment-info-clabe");
  await expect(clabe).toBeVisible();
  for (const bad of ["032180000118359718", "03218000011835971", "０３２１８００００１１８３５９７１９"]) {
    await clabe.fill(bad);
    await expect(page.getByTestId("payment-info-save")).toBeDisabled();
  }
  await clabe.fill("0321 8000 0118 3597 19");
  await expect(page.getByText(/CLABE válida/)).toBeVisible();
  await assertDodVisual(page);
  expect(log.filter((l) => l.method === "PUT").length).toBe(0);
});

test("QA-S3-04f (D8): SUPERVISOR ve los datos en solo lectura y no puede guardar", async ({ page }) => {
  await login(page, "SUPERVISOR");
  const { log } = await mockApi(page, {
    "/auth/me": { body: d.me("SUPERVISOR") },
    "GET /board/boards/*/payment-info": { body: d.paymentInfo },
  });
  await page.goto(url);
  await expect(page.getByTestId("payment-info-readonly-banner")).toBeVisible();
  await expect(page.getByTestId("payment-info-save")).toHaveCount(0);
  expect(log.filter((l) => l.method === "PUT").length).toBe(0);
});

test("QA-S3-04i: instrucciones con <script> se muestran como texto en la vista previa", async ({ page }) => {
  await login(page, "ADMINISTRADOR");
  await mockApi(page, {
    "/auth/me": { body: d.me("ADMINISTRADOR") },
    "GET /board/boards/*/payment-info": { body: { ...d.paymentInfo, instructions: "<script>window.__xss=1</script>" } },
  });
  await page.goto(url);
  await expect(page.getByTestId("payment-info-clabe")).toBeVisible();
  // En móvil la vista previa va plegada: se busca en todo el DOM.
  expect(await page.locator("script", { hasText: "__xss" }).count()).toBe(0);
  expect(await page.evaluate(() => (window as any).__xss)).toBeUndefined();
});

test("S10-04 (ARQ-51): 403 en Datos de pago → 'No tienes acceso a este condominio.' sin Reintentar", async ({ page }) => {
  await login(page, "SUPERVISOR");
  await mockApi(page, {
    "/auth/me": { body: d.me("SUPERVISOR") },
    "GET /board/boards/*/payment-info": { status: 403, body: {} },
  });
  await page.goto(url);
  await expect(page.getByTestId("admin-board-forbidden")).toContainText("No tienes acceso a este condominio.");
  await expect(page.getByRole("button", { name: "Reintentar" })).toHaveCount(0);
});
