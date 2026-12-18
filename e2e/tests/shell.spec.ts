// S3-02: shell, U5 (logout con confirmación) y U12 (recargar board-* como ADMINISTRADOR abre (company)).
import { expect, test } from "@playwright/test";
import * as d from "../fixtures/data";
import { condominoApi, fixClock, login, mockApi } from "../fixtures/harness";

test("QA-S3-02e (U5): menú de cuenta → Cancelar conserva la sesión; Confirmar la cierra", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile", "U5 es del topbar móvil");
  await fixClock(page);
  await login(page, "CONDOMINO");
  await mockApi(page, condominoApi());
  await page.goto("/");
  await page.getByTestId("account-menu-button").click();
  await page.getByTestId("logout-button").click();
  await page.getByTestId("logout-cancel").click();
  expect(await page.evaluate(() => localStorage.getItem("jwt"))).not.toBeNull();
  await page.getByTestId("account-menu-button").click();
  await page.getByTestId("logout-button").click();
  await page.getByTestId("logout-confirm").click();
  await expect(page).toHaveURL(/\/login/);
  expect(await page.evaluate(() => localStorage.getItem("jwt"))).toBeNull();
});

test("QA-S3-02f: tab bar del condómino solo en móvil", async ({ page }, info) => {
  await fixClock(page);
  await login(page, "CONDOMINO");
  await mockApi(page, condominoApi());
  await page.goto("/");
  await expect(page.getByTestId("balance-hero")).toBeVisible();
  if (info.project.name === "mobile") await expect(page.getByTestId("condomino-tabbar")).toBeVisible();
  else await expect(page.getByTestId("condomino-tabbar")).toHaveCount(0);
});

test("QA-S3-02d (U12): ADMINISTRADOR recarga /board-payment-info → pantalla de (company), no de superadmin", async ({ page }) => {
  await login(page, "ADMINISTRADOR");
  await mockApi(page, {
    "/auth/me": { body: d.me("ADMINISTRADOR") },
    "/board/boards/*/payment-info": { body: d.paymentInfo },
    "/board/boards": { body: { content: [] } },
  });
  await page.goto(`/board-payment-info?boardId=${d.BOARD}&orgId=${d.ORG}&boardName=Ejemplo`);
  await expect(page.getByTestId("payment-info-clabe")).toBeVisible();
  await expect(page).toHaveURL(/\/board-payment-info/);
});

test("QA-S3-02d: ADMINISTRADOR en /admin/* no ve la pantalla de superadmin", async ({ page }) => {
  await login(page, "ADMINISTRADOR");
  await mockApi(page, { "/auth/me": { body: d.me("ADMINISTRADOR") }, "/tenant": { body: { content: [] } } });
  await page.goto("/admin/tenants");
  await expect(page).not.toHaveURL(/\/admin\/tenants/, { timeout: 10_000 });
});

test("Foco visible: Tab en el login muestra anillo de foco", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await mockApi(page, {});
  await page.goto("/login");
  // Espera a que el formulario esté hidratado: sin esto, Tab puede llegar antes y el foco queda en <body> (intermitente en frío).
  await expect(page.getByRole("button", { name: /Mostrar contraseña/i })).toBeVisible();
  await page.keyboard.press("Tab");
  const ring = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return "sin foco";
    const s = getComputedStyle(el);
    return `${s.outlineStyle}|${s.outlineWidth}|${s.boxShadow}`;
  });
  expect(ring).not.toBe("sin foco");
  expect(ring === "none|0px|none", `sin indicador de foco: ${ring}`).toBe(false);
});
