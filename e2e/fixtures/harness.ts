// e2e/fixtures/harness.ts — sesión, API simulada, reloj y verificaciones transversales (§0 de los casos QA).
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, type Route } from "@playwright/test";
import * as d from "./data";

export type Reply = { status?: number; body?: unknown; delayMs?: number; abort?: boolean };
export type ApiMap = Record<string, Reply | ((route: Route) => Promise<void> | void)>;

/** Llamadas registradas (método + ruta sin host) para contar peticiones. */
export type ApiLog = { method: string; path: string }[];

/** Sesión: JWT en localStorage (clave `jwt`, la de lib/auth.ts) antes de que cargue la app. */
export async function login(page: Page, role: d.Role, name?: string | null) {
  const token = d.testJwt(`u-${role.toLowerCase()}`);
  await page.addInitScript((t) => window.localStorage.setItem("jwt", t), token);
  return token;
}

/** Reloj fijo: 15 dic 2026 18:00 CDMX (la especificación de Diseño). */
export async function fixClock(page: Page, iso = "2026-12-16T00:00:00Z") {
  await page.clock.setFixedTime(new Date(iso));
}

/**
 * Intercepta TODO /condos/api/**. La clave del mapa es "MÉTODO /ruta" o "/ruta" (cualquier método); la ruta se
 * compara sin query string y admite `*` como comodín de un segmento. Lo no mapeado responde 404 y queda en `unmatched`.
 */
export async function mockApi(page: Page, map: ApiMap) {
  const log: ApiLog = [];
  const unmatched: string[] = [];
  const entries = Object.entries(map).map(([k, v]) => {
    const [m, p] = k.includes(" ") ? k.split(" ") : ["*", k];
    const re = new RegExp("^" + p.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]+") + "$");
    return { m, re, v };
  });
  await page.route("**/condos/api/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.replace(/^.*\/condos\/api/, "");
    log.push({ method: req.method(), path });
    const hit = entries.find((e) => (e.m === "*" || e.m === req.method()) && e.re.test(path));
    if (!hit) { unmatched.push(`${req.method()} ${path}`); return route.fulfill({ status: 404, json: { error: "not_mocked" } }); }
    if (typeof hit.v === "function") return hit.v(route);
    const r = hit.v as Reply;
    if (r.delayMs) await new Promise((res) => setTimeout(res, r.delayMs));
    if (r.abort) return route.abort("connectionrefused");
    return route.fulfill({ status: r.status ?? 200, json: r.body ?? {} });
  });
  return { log, unmatched };
}

/** API base del condómino con los datos de ejemplo; `over` reemplaza rutas puntuales. */
export function condominoApi(over: ApiMap = {}, name: string | null = null): ApiMap {
  return {
    "/auth/me": { body: d.me("CONDOMINO", name) },
    "/board/units/mine": { body: d.units },
    "/billing/account-statement/summary": { body: d.summary },
    "/billing/account-statement": { body: d.statement() },
    "/board/boards/*/payment-info": { body: d.paymentInfo },
    "/board/boards/*/announcements": { body: d.announcements },
    ...over,
  };
}

/**
 * Hallazgos ya registrados en sprint-3.md ("Verificación QA") que el arnés tolera mientras están abiertos.
 * Cada id se borra de aquí cuando se corrige: así el test vuelve a exigirlo.
 */
export const KNOWN_AXE: string[] = [
  // vacío: QA-S3-H1 (document-title) corregido en S3-17
];

/** Objetivos < 44 px ya registrados (Revisión visual de Diseño, ajustes 3 y 8). Se borran al corregirse. */
export const KNOWN_SMALL_TARGETS: RegExp[] = [
  // vacío: Diseño S3-07 ajuste 8 y S3-03 ajuste 3 corregidos en S3-17
];

const ENUMS = /\b(PENDING|PAID|PARTIALLY_PAID|OVERDUE|CANCELLED|RECONCILED|REJECTED|TRANSFER|CASH|CARD|DEPOSIT|REFUNDED)\b/;

/** DoD visual transversal sobre la página ya cargada. */
export async function assertDodVisual(page: Page, opts: { skipTargetSize?: boolean } = {}) {
  const text = await page.locator("body").innerText();
  expect(text, "enums del backend visibles").not.toMatch(ENUMS);
  // © ® ™ son "Extended_Pictographic" en Unicode pero no son emojis: se excluyen.
  expect(text.replace(/[\u00A9\u00AE\u2122]/g, ""), "emojis visibles").not.toMatch(/\p{Extended_Pictographic}/u);
  expect(text).not.toMatch(/Próximamente|Gasto del mes/);
  expect(text, "marca anterior visible").not.toMatch(/tokko/i);

  // Contraste AA y nombres accesibles (axe).
  // `as never`: los tipos de playwright-core que trae axe no coinciden con @playwright/test 1.63 (misma API en runtime).
  const axe = await new AxeBuilder({ page: page as never }).withTags(["wcag2a", "wcag2aa"]).analyze();
  const relevant = axe.violations.filter((v) => !KNOWN_AXE.includes(v.id)).map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
  expect(relevant, "violaciones axe WCAG 2 AA").toEqual([]);

  // Todo botón visible con nombre accesible y objetivo táctil de 44 px o más.
  const buttons = page.getByRole("button");
  const n = await buttons.count();
  const small: string[] = [];
  for (let i = 0; i < n; i++) {
    const b = buttons.nth(i);
    if (!(await b.isVisible())) continue;
    const name = (await b.getAttribute("aria-label")) ?? (await b.innerText()).trim();
    expect(name, `botón #${i} sin nombre accesible`).not.toBe("");
    if (!opts.skipTargetSize) {
      const box = await b.boundingBox();
      if (KNOWN_SMALL_TARGETS.some((r) => r.test(name))) continue;
      if (box && (box.height < 43.5 || box.width < 43.5)) small.push(`${name} ${Math.round(box.width)}x${Math.round(box.height)}`);
    }
  }
  expect(small, "objetivos táctiles < 44 px").toEqual([]);
}

/** Registra peticiones a fuentes remotas (deben ser 0). Llamar antes de navegar. */
export function watchRemoteFonts(page: Page) {
  const hits: string[] = [];
  page.on("request", (r) => { if (/fonts\.(googleapis|gstatic)\.com/.test(r.url())) hits.push(r.url()); });
  return hits;
}
