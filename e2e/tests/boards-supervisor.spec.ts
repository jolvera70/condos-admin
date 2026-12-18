// S7-05 (S7-REV-01): solo el ADMINISTRADOR da de alta condominios y decide quién los supervisa. El SUPERVISOR ve
// su lista sin "Crear condominio", sin "Editar" ni selector de supervisor, y la pantalla no pide la lista de
// supervisores ni manda POST/PUT de boards. Control: el ADMINISTRADOR sí ve ambos controles.
import { expect, test } from "@playwright/test";
import * as d from "../fixtures/data";
import { login, mockApi } from "../fixtures/harness";

function boardsApi(role: d.Role) {
  return {
    "/auth/me": { body: d.me(role) },
    "GET /board/boards": { body: { content: [{ ...d.boards[0], supervisorUserId: "u-supervisor" }] } },
    "GET /user/users": { body: [{ id: "u-supervisor", fullName: "Ana López", email: "ana@example.test" }] },
    "GET /tenant": { body: { content: [{ id: d.ORG, name: "Condominios Ejemplo" }] } },
    "GET /tenant/lookup": { body: [{ id: d.ORG, name: "Condominios Ejemplo" }] },
    "GET /tenant/*": { body: { id: d.ORG, name: "Condominios Ejemplo" } },
  };
}

test("S7-05 (S7-REV-01): el SUPERVISOR no ve 'Crear condominio', 'Editar' ni el selector de supervisor", async ({ page }) => {
  await login(page, "SUPERVISOR");
  const { log } = await mockApi(page, boardsApi("SUPERVISOR"));
  await page.goto("/boards");
  await expect(page.getByText("Torres del Sol").first()).toBeVisible();
  await expect(page.getByTestId("boards-create-toggle")).toHaveCount(0);
  await expect(page.getByTestId(`board-edit-${d.BOARD}`)).toHaveCount(0);
  await expect(page.getByTestId("board-create-supervisor")).toHaveCount(0);
  await expect(page.getByTestId("board-edit-supervisor")).toHaveCount(0);
  expect(log.filter((l) => l.path.startsWith("/user/users"))).toEqual([]);
  expect(log.filter((l) => l.path.startsWith("/board/boards") && l.method !== "GET")).toEqual([]);
});

test("S7-05 (control): el ADMINISTRADOR crea condominios y asigna supervisor", async ({ page }) => {
  await login(page, "ADMINISTRADOR");
  await mockApi(page, boardsApi("ADMINISTRADOR"));
  await page.goto("/boards");
  await expect(page.getByText("Torres del Sol").first()).toBeVisible();
  await page.getByTestId("boards-create-toggle").click();
  await expect(page.getByTestId("board-create-supervisor")).toBeVisible();
  await page.getByTestId(`board-edit-${d.BOARD}`).click();
  await expect(page.getByTestId("board-edit-supervisor")).toHaveValue("u-supervisor");
});
