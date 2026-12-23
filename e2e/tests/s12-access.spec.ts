// S12-02 / S12-03 / S12-04 (Diseño sprint-12-diseno.md): recuperar contraseña, definir contraseña por invitación,
// aviso de privacidad público y PrivacyGate. API simulada; nunca se muestra el token, e.message ni enums.
import { expect, test, type Page, type Route } from "@playwright/test";
import { PRIVACY_VERSION } from "../../content/avisoPrivacidad";
import * as d from "../fixtures/data";
import { assertDodVisual, login, mockApi, type ApiMap } from "../fixtures/harness";
import { capture } from "../fixtures/staff";

const TOKEN = "q".repeat(43);
const RENEWED = d.testJwt("u-administrador-pv");
// S12-06: el shell de la app (escritorio: cerrar sesión del menú lateral; móvil: menú de cuenta).
const shell = (page: Page) => page.getByTestId("logout-button").or(page.getByTestId("account-menu-button"));
const mobile = (page: Page) => (page.viewportSize()?.width ?? 1366) < 768;

function recorder() {
  const calls: { method: string; path: string; body: any }[] = [];
  const rec = (status: number, json: unknown = {}) => (route: Route) => {
    const r = route.request();
    calls.push({ method: r.method(), path: new URL(r.url()).pathname.replace(/^.*\/condos\/api/, ""), body: r.postDataJSON?.() ?? null });
    return status === 202 || status === 204 ? route.fulfill({ status }) : route.fulfill({ status, json });
  };
  return { calls, rec };
}

async function noLeaks(page: Page) {
  const text = await page.locator("body").innerText();
  expect(text).not.toContain(TOKEN);
  expect(text).not.toMatch(/\b(RESET|INVITE|INVITED|INVITE_EXPIRED|ACTIVE)\b|Exception|detalle-interno/);
}

test.describe("S12-02: ¿Olvidaste tu contraseña?", () => {
  test("login → recuperar con el correo precargado; existente e inexistente dan el MISMO estado; reenviar espera 60 s", async ({ page }, info) => {
    const { calls, rec } = recorder();
    await mockApi(page, { "POST /auth/password/forgot": rec(202) });
    await page.goto("/login");
    await page.getByTestId("login-email").fill("ana@example.test");
    await page.getByTestId("login-forgot").click();
    await expect(page).toHaveURL(/\/recuperar$/);
    await expect(page.getByTestId("forgot-email")).toHaveValue("ana@example.test");
    await assertDodVisual(page);
    await capture(page, "recuperar", info.project.name);
    await page.getByTestId("forgot-submit").click();
    await expect(page.getByTestId("forgot-sent")).toContainText("Revisa tu correo");
    const sentA = (await page.getByTestId("forgot-sent").innerText()).replace("ana@example.test", "X");
    await expect(page.getByTestId("forgot-resend")).toBeDisabled();
    await expect(page.getByTestId("forgot-resend")).toContainText(/Enviar de nuevo \(0:[0-5]\d\)/);
    await assertDodVisual(page);
    await capture(page, "recuperar-enviado", info.project.name);
    // correo inexistente (el servidor responde igual): mismo estado y mismo texto
    await page.goto("/recuperar");
    await page.getByTestId("forgot-email").fill("nadie@example.test");
    await page.getByTestId("forgot-submit").click();
    await expect(page.getByTestId("forgot-sent")).toBeVisible();
    expect((await page.getByTestId("forgot-sent").innerText()).replace("nadie@example.test", "X")).toBe(sentA);
    expect(calls.map((c) => c.body)).toEqual([{ email: "ana@example.test" }, { email: "nadie@example.test" }]);
  });

  test("validación local, 429 sin estado Enviado y red caída con texto humano", async ({ page }) => {
    let status = 429;
    await mockApi(page, { "POST /auth/password/forgot": (r: Route) => r.fulfill({ status, json: { message: "detalle-interno" } }) });
    await page.goto("/recuperar");
    await page.getByTestId("forgot-submit").click();
    await expect(page.getByTestId("forgot")).toContainText("Escribe tu correo.");
    await page.getByTestId("forgot-email").fill("ana@");
    await page.getByTestId("forgot-submit").click();
    await expect(page.getByTestId("forgot")).toContainText("Escribe un correo válido.");
    await page.getByTestId("forgot-email").fill("ana@example.test");
    await page.getByTestId("forgot-submit").click();
    await expect(page.getByTestId("forgot-error")).toContainText("Hiciste demasiadas solicitudes.");
    await expect(page.getByTestId("forgot-sent")).toHaveCount(0);
    status = 500;
    await page.getByTestId("forgot-submit").click();
    await expect(page.getByTestId("forgot-error")).toContainText("No pudimos enviar la solicitud.");
    await noLeaks(page);
  });

  test("restablecer: el token sale de la barra, política y confirmación locales, 204 → éxito → login con aviso", async ({ page }, info) => {
    const { calls, rec } = recorder();
    await mockApi(page, {
      "POST /auth/password/token/check": rec(200, { emailMasked: "a***@example.test" }),
      "POST /auth/password/reset": rec(204),
    });
    await page.goto(`/restablecer#t=${TOKEN}`);
    await expect(page.getByTestId("reset")).toContainText("Crea una contraseña nueva");
    await expect(page.getByTestId("reset")).toContainText("a***@example.test");
    expect(await page.evaluate(() => location.href)).not.toContain(TOKEN);
    expect(await page.locator('meta[name="referrer"]').getAttribute("content")).toBe("no-referrer");
    await page.getByTestId("reset-password").fill("123");
    await page.getByTestId("reset-confirm").fill("123");
    await page.getByTestId("reset-submit").click();
    await expect(page.getByTestId("reset")).toContainText("al menos 10 caracteres");
    await page.getByTestId("reset-password").fill("cielo azul de enero");
    await page.getByTestId("reset-confirm").fill("cielo azul de febrero");
    await page.getByTestId("reset-submit").click();
    await expect(page.getByTestId("reset")).toContainText("Las contraseñas no coinciden.");
    expect(calls.filter((c) => c.path === "/auth/password/reset")).toHaveLength(0);
    await assertDodVisual(page);
    await capture(page, "restablecer", info.project.name);
    await page.getByTestId("reset-confirm").fill("cielo azul de enero");
    await page.getByTestId("reset-submit").click();
    await expect(page.getByTestId("reset-done")).toContainText("Listo, tu contraseña cambió");
    await assertDodVisual(page);
    await capture(page, "restablecer-listo", info.project.name);
    expect(calls.find((c) => c.path === "/auth/password/reset")!.body).toEqual({ token: TOKEN, newPassword: "cielo azul de enero" });
    await page.getByTestId("reset-go-login").click();
    await expect(page.getByTestId("login-notice")).toContainText("Tu contraseña quedó guardada.");
    await noLeaks(page);
  });

  test("enlace vencido/usado (410), sin token o 400 de política del servidor", async ({ page }, info) => {
    await mockApi(page, { "POST /auth/password/token/check": { status: 410, body: { message: "detalle-interno" } } });
    await page.goto(`/restablecer#t=${TOKEN}`);
    await expect(page.getByTestId("reset-invalid")).toContainText("Este enlace ya no funciona");
    await assertDodVisual(page);
    await capture(page, "restablecer-vencido", info.project.name);
    await page.getByTestId("reset-request-new").click();
    await expect(page).toHaveURL(/\/recuperar$/);
    await page.goto("/restablecer");
    await expect(page.getByTestId("reset-invalid")).toBeVisible();
    await noLeaks(page);
  });

  test("restablecer con sesión abierta: al terminar se cierra la sesión local", async ({ page }) => {
    await login(page, "ADMINISTRADOR");
    await mockApi(page, {
      "/auth/me": { body: d.me("ADMINISTRADOR", "Ana Ruiz") },
      "POST /auth/password/token/check": { body: { emailMasked: "a***@example.test" } },
      "POST /auth/password/reset": (r: Route) => r.fulfill({ status: 400, json: { message: "La contraseña no puede contener tu correo." } }),
    });
    await page.goto(`/restablecer#t=${TOKEN}`);
    await page.getByTestId("reset-password").fill("cielo azul de enero");
    await page.getByTestId("reset-confirm").fill("cielo azul de enero");
    await page.getByTestId("reset-submit").click();
    await expect(page.getByTestId("reset")).toContainText("La contraseña no puede contener tu correo.");
    await page.route("**/condos/api/auth/password/reset", (r) => r.fulfill({ status: 204 }));
    await page.getByTestId("reset-submit").click();
    await expect(page.getByTestId("reset-done")).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("jwt"))).toBeNull();
  });
});

test.describe("S12-03: definir la contraseña desde la invitación", () => {
  test("datos de la invitación, casilla del aviso obligatoria, 200 → éxito → login con el correo precargado", async ({ page }, info) => {
    const { calls, rec } = recorder();
    await mockApi(page, {
      "POST /auth/password/token/check": rec(200, { emailMasked: "m***@example.test", orgName: "Administra Bien", boardName: "Torres del Sol", unitIdentifier: "Torre A-302" }),
      "POST /auth/password/invite/accept": rec(200, { email: "marta@example.test" }),
    });
    await page.goto(`/definir-contrasena#t=${TOKEN}`);
    await expect(page.getByTestId("set-password")).toContainText("Te damos la bienvenida a condomina");
    await expect(page.getByTestId("set-password")).toContainText("Administra Bien te dio acceso a Torre A-302, Torres del Sol");
    expect(await page.evaluate(() => location.href)).not.toContain(TOKEN);
    await page.getByTestId("set-password-password").fill("fresa limon tamarindo");
    await page.getByTestId("set-password-confirm").fill("fresa limon tamarindo");
    await expect(page.getByTestId("set-password-submit")).toBeDisabled();
    await assertDodVisual(page);
    await capture(page, "definir-contrasena", info.project.name);
    await page.getByTestId("set-password-privacy").click();
    await page.getByTestId("set-password-submit").click();
    await expect(page.getByTestId("set-password-done")).toContainText("Tu cuenta está lista");
    expect(calls.find((c) => c.path === "/auth/password/invite/accept")!.body).toEqual({ token: TOKEN, newPassword: "fresa limon tamarindo", privacyVersion: PRIVACY_VERSION });
    await page.getByTestId("set-password-go-login").click();
    await expect(page.getByTestId("login-email")).toHaveValue("marta@example.test");
    await expect(page.getByTestId("login-notice")).toBeVisible();
    await noLeaks(page);
  });

  test("invitación vencida (410): sin autoservicio de reenvío; iniciar sesión u olvidé", async ({ page }, info) => {
    await mockApi(page, { "POST /auth/password/token/check": { status: 410 } });
    await page.goto(`/definir-contrasena#t=${TOKEN}`);
    await expect(page.getByTestId("set-password-invalid")).toContainText("Esta invitación ya no funciona");
    await expect(page.getByTestId("set-password-go-login")).toBeVisible();
    await expect(page.getByTestId("set-password-forgot")).toBeVisible();
    await assertDodVisual(page);
    await capture(page, "definir-contrasena-vencida", info.project.name);
  });
});

test.describe("S12-04: aviso de privacidad", () => {
  test("pantalla pública: 10 apartados, versión, borrador y placeholders resaltados; enlaces desde login", async ({ page }, info) => {
    await mockApi(page, {});
    await page.goto("/login");
    await page.getByTestId("login-privacy-link").click();
    await expect(page).toHaveURL(/\/aviso-de-privacidad$/);
    const doc = page.getByTestId("privacy");
    await expect(doc).toContainText("Aviso de privacidad");
    await expect(doc).toContainText(`Versión ${PRIVACY_VERSION}`);
    await expect(page.getByTestId("privacy-draft")).toContainText("Borrador.");
    for (const n of ["1.", "2.", "3.", "4.", "5.", "6.", "7.", "8.", "9.", "10."]) await expect(doc.getByRole("heading", { name: new RegExp(`^${n.replace(".", "\\.")} `) })).toHaveCount(1);
    expect(await page.getByTestId("privacy-placeholder").count()).toBeGreaterThan(5);
    await assertDodVisual(page);
    await capture(page, "aviso-de-privacidad", info.project.name);
    await page.getByTestId("privacy-login").click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test("PrivacyGate: sin aceptar no entra a la landing; aceptar exige la casilla y guarda la versión", async ({ page }, info) => {
    await login(page, "ADMINISTRADOR");
    let accepted: string | null = null;
    const { calls, rec } = recorder();
    const map: ApiMap = {
      "GET /auth/me": (r: Route) => r.fulfill({ json: d.me("ADMINISTRADOR", "Ana Ruiz", { acceptedVersion: accepted }) }),
      // S12-06: la aceptación devuelve un token renovado (con la versión aceptada) que sustituye al guardado.
      "POST /auth/me/privacy-acceptance": (r: Route) => { accepted = PRIVACY_VERSION; return rec(200, { token: RENEWED, acceptedVersion: PRIVACY_VERSION })(r); },
      "/board/boards": { body: { content: [] } },
      "/billing/summary": { body: {} },
      "/tenant": { body: { content: [] } },
    };
    await mockApi(page, map);
    await page.goto("/");
    await expect(page.getByTestId("privacy-gate")).toContainText("Antes de continuar, revisa nuestro aviso de privacidad");
    await expect(page.getByTestId("app-sidebar")).toHaveCount(0);
    await expect(page.getByTestId("privacy-gate-accept")).toBeDisabled();
    await assertDodVisual(page);
    await capture(page, "privacy-gate", info.project.name);
    await page.getByTestId("privacy-gate-check").click();
    await page.getByTestId("privacy-gate-accept").click();
    await expect(page.getByTestId("privacy-gate")).toHaveCount(0);
    expect(calls.find((c) => c.path === "/auth/me/privacy-acceptance")!.body).toEqual({ version: PRIVACY_VERSION });
    expect(await page.evaluate(() => localStorage.getItem("jwt"))).toBe(RENEWED);
    // enlace al aviso en el shell (escritorio: pie; móvil: menú de cuenta)
    if (mobile(page)) {
      await page.getByTestId("account-menu-button").click();
      await page.getByTestId("account-menu-privacy").click();
    } else {
      await page.getByTestId("nav-privacy").click();
    }
    await expect(page.getByTestId("privacy")).toBeVisible();
    await expect(page.getByTestId("privacy-back")).toBeVisible();
  });

  test("PrivacyGate: versión nueva → «Actualizamos…»; «No acepto» → cerrar sesión", async ({ page }) => {
    await login(page, "CONDOMINO");
    await mockApi(page, { "/auth/me": { body: d.me("CONDOMINO", "Marta Ruiz", { acceptedVersion: "2026-01-vieja" }) } });
    await page.goto("/");
    await expect(page.getByTestId("privacy-gate")).toContainText("Actualizamos nuestro aviso de privacidad");
    await page.getByTestId("privacy-gate-decline").click();
    await expect(page.getByTestId("privacy-decline-dialog")).toContainText("¿Salir sin aceptar?");
    await page.getByTestId("privacy-decline-confirm").click();
    await expect(page).toHaveURL(/\/login$/);
    expect(await page.evaluate(() => localStorage.getItem("jwt"))).toBeNull();
  });

  test("SUPERADMIN exento del aviso", async ({ page }) => {
    await login(page, "SUPERADMIN" as d.Role);
    await mockApi(page, { "/auth/me": { body: { ...d.me("SUPERADMIN" as d.Role, "Soporte", null) } }, "/tenant": { body: { content: [] } } });
    await page.goto("/");
    await page.waitForTimeout(1500);
    await expect(page.getByTestId("privacy-gate")).toHaveCount(0);
  });
});

test.describe("S12-06: el aviso no se salta (S12-REV-01/02)", () => {
  test("login: si /auth/me falla no queda sesión ni se entra a la app; al reintentar entra (y pasa por la PrivacyGate)", async ({ page }) => {
    let meFails = true;
    const map: ApiMap = {
      "POST /auth/login": { body: { token: d.testJwt("u-administrador"), orgId: d.ORG, roles: ["ADMINISTRADOR"] } },
      "GET /auth/me": (r: Route) => meFails ? r.fulfill({ status: 500, json: { message: "detalle-interno" } })
        : r.fulfill({ json: d.me("ADMINISTRADOR", "Ana Ruiz", { acceptedVersion: null }) }),
      "/board/boards": { body: { content: [] } },
      "/billing/summary": { body: {} },
      "/tenant": { body: { content: [] } },
    };
    await mockApi(page, map);
    await page.goto("/login");
    await page.getByTestId("login-email").fill("ana@example.test");
    await page.getByTestId("login-password").fill("x".repeat(12));
    await page.getByTestId("login-submit").click();
    await expect(page.getByTestId("login-error")).toContainText(/No pudimos conectar/);
    await page.waitForTimeout(800);
    await expect(page).toHaveURL(/\/login$/);
    await expect(shell(page)).toHaveCount(0);
    await expect(page.getByTestId("privacy-gate")).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem("jwt"))).toBeNull();
    // al recargar tampoco hay sesión
    await page.reload();
    await expect(page.getByTestId("login-email")).toBeVisible();
    meFails = false;
    await page.getByTestId("login-email").fill("ana@example.test");
    await page.getByTestId("login-password").fill("x".repeat(12));
    await page.getByTestId("login-submit").click();
    await expect(page.getByTestId("privacy-gate")).toBeVisible();
    await expect(shell(page)).toHaveCount(0);
  });

  test("403 PRIVACY_NOT_ACCEPTED de una API de negocio → PrivacyGate; aceptar renueva el token y la app sigue", async ({ page }) => {
    await login(page, "ADMINISTRADOR");
    let renewed = false;
    const { calls, rec } = recorder();
    const blocked = (json: unknown) => (r: Route) => renewed ? r.fulfill({ json })
      : r.fulfill({ status: 403, json: { code: "PRIVACY_NOT_ACCEPTED", message: "PRIVACY_NOT_ACCEPTED", status: 403 } });
    await mockApi(page, {
      // /me dice que ya aceptó (p. ej. en otro dispositivo), pero el token no lleva la versión: el servidor manda.
      "GET /auth/me": { body: { ...d.me("ADMINISTRADOR", "Ana Ruiz"), privacy: { acceptedVersion: PRIVACY_VERSION, currentVersion: PRIVACY_VERSION, required: false } } },
      "POST /auth/me/privacy-acceptance": (r: Route) => { renewed = true; return rec(200, { token: RENEWED, acceptedVersion: PRIVACY_VERSION })(r); },
      "/board/boards": blocked({ content: [] }),
      "/billing/summary": blocked({}),
      "/tenant": blocked({ content: [] }),
    });
    await page.goto("/");
    await expect(page.getByTestId("privacy-gate")).toBeVisible();
    await expect(shell(page)).toHaveCount(0);
    await page.getByTestId("privacy-gate-check").click();
    await page.getByTestId("privacy-gate-accept").click();
    await expect(page.getByTestId("privacy-gate")).toHaveCount(0);
    await expect(shell(page).first()).toBeVisible();
    expect(calls.find((c) => c.path === "/auth/me/privacy-acceptance")!.body).toEqual({ version: PRIVACY_VERSION });
    expect(await page.evaluate(() => localStorage.getItem("jwt"))).toBe(RENEWED);
  });

  test("la versión vigente la da el servidor (/auth/me): se acepta esa, no la empaquetada", async ({ page }) => {
    await login(page, "CONDOMINO");
    const { calls, rec } = recorder();
    await mockApi(page, {
      "GET /auth/me": { body: { ...d.me("CONDOMINO", "Marta Ruiz"), privacy: { acceptedVersion: PRIVACY_VERSION, currentVersion: "2027-02-servidor", required: true } } },
      "POST /auth/me/privacy-acceptance": rec(200, { token: RENEWED, acceptedVersion: "2027-02-servidor" }),
    });
    await page.goto("/");
    await expect(page.getByTestId("privacy-gate")).toContainText("Actualizamos nuestro aviso de privacidad");
    await page.getByTestId("privacy-gate-check").click();
    await page.getByTestId("privacy-gate-accept").click();
    await expect.poll(() => calls.find((c) => c.path === "/auth/me/privacy-acceptance")?.body).toEqual({ version: "2027-02-servidor" });
  });
});
