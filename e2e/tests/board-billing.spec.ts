// S4-03 (ARQ-29, bug P1): cobranza del administrador. Botón "Generar cargos" deshabilitado con contraste ≥ 3:1,
// chips de método a ≥ 12 px y la sección "Generar cargos del mes" sin violaciones de contraste de axe.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import * as d from "../fixtures/data";
import { login, mockApi } from "../fixtures/harness";

const url = `/board-billing?boardId=${d.BOARD}&orgId=${d.ORG}&boardName=Ejemplo`;

function billingApi() {
  return {
    "/auth/me": { body: d.me("ADMINISTRADOR") },
    "GET /billing/boards/*/schedules": { body: [] }, // sin cuota → "Generar cargos" deshabilitado
    "GET /board/boards/*/units": { body: d.units },
    // chargeIds explícitos: la pantalla lee p.chargeIds.length sin "?." (hallazgo anotado para el backlog).
    "GET /billing/account-statement": { body: d.statement(d.summary, d.charges, d.payments.map((p) => ({ ...p, chargeIds: [] }))) },
  };
}

/** Contraste texto/fondo del botón, con la opacidad efectiva (WCAG 2.x, fórmula de luminancia relativa). */
async function buttonContrast(btn: Locator) {
  return btn.evaluate((el) => {
    const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
    const lum = ([r, g, b]: number[]) => {
      const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const label = Array.from(el.querySelectorAll<HTMLElement>("*")).find((n) => n.childElementCount === 0 && n.textContent?.trim());
    const s = getComputedStyle(el);
    const fg = lum(rgb(getComputedStyle(label ?? el).color));
    const bg = lum(rgb(s.backgroundColor));
    return { ratio: (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05), opacity: Number(s.opacity) };
  });
}

/** Tamaños de letra (px) de todo texto visible dentro del contenedor. */
async function fontSizes(scope: Locator) {
  return scope.evaluate((root) =>
    Array.from(root.querySelectorAll<HTMLElement>("*"))
      .filter((n) => Array.from(n.childNodes).some((c) => c.nodeType === 3 && c.textContent?.trim()) && n.offsetParent !== null)
      .map((n) => ({ text: n.textContent?.trim().slice(0, 30), px: parseFloat(getComputedStyle(n).fontSize) })),
  );
}

async function axeContrast(page: Page, selector: string) {
  const r = await new AxeBuilder({ page: page as never }).include(selector).withTags(["wcag2a", "wcag2aa"]).analyze();
  return r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
}

test("S4-03: 'Generar cargos' deshabilitado ≥ 3:1, texto ≥ 12 px y la sección sin violaciones de axe", async ({ page }) => {
  await login(page, "ADMINISTRADOR");
  await mockApi(page, billingApi());
  await page.goto(url);
  const section = page.getByTestId("billing-generate-section");
  await expect(section).toBeVisible();
  const btn = page.getByTestId("billing-generate-btn");
  await expect(btn).toHaveAttribute("aria-disabled", "true");

  const c = await buttonContrast(btn);
  expect(c.opacity, "sin opacidad encima del estado deshabilitado").toBe(1);
  expect(c.ratio, "contraste del botón deshabilitado").toBeGreaterThanOrEqual(3);

  const small = (await fontSizes(section)).filter((f) => f.px < 12);
  expect(small, "texto < 12 px en la sección").toEqual([]);
  expect(await axeContrast(page, '[data-testid="billing-generate-section"]'), "axe en la sección").toEqual([]);
});

test("S4-03: chips de método de pago a ≥ 12 px, en español y sin violaciones de contraste", async ({ page }) => {
  await login(page, "ADMINISTRADOR");
  await mockApi(page, billingApi());
  await page.goto(url);
  await page.getByRole("button", { name: "Torre A-302" }).click();
  await page.getByRole("button", { name: "Registrar pago" }).click();
  const chip = page.getByTestId("billing-method-TRANSFER");
  await expect(chip).toBeVisible();
  await expect(chip).toHaveText("Transferencia");
  for (const m of ["TRANSFER", "CARD", "CASH", "OTHER"]) {
    const sizes = await fontSizes(page.getByTestId(`billing-method-${m}`));
    expect(sizes.length).toBeGreaterThan(0);
    expect(sizes.filter((f) => f.px < 12), `chip ${m}`).toEqual([]);
  }
  const chips = await axeContrast(page, '[data-testid^="billing-method-"]');
  expect(chips.filter((v) => v.startsWith("color-contrast")), "contraste de los chips").toEqual([]);
});
