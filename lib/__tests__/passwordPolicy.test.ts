/** S3-16 (D9): misma política que el backend. */
import { passwordProblem } from "../passwordPolicy";

describe("passwordProblem", () => {
  it("longitud, comunes y correo", () => {
    expect(passwordProblem("corta")).toContain("10 caracteres");
    expect(passwordProblem("")).toContain("10 caracteres");
    expect(passwordProblem("1234567890")).toContain("común");
    expect(passwordProblem("zzzzzzzzzzzz")).toContain("común");
    expect(passwordProblem("soyANA.LOPEZ2026", "ana.lopez@example.com")).toContain("correo");
    expect(passwordProblem("gato verde en la azotea", "ana@example.com")).toBeNull();
  });
});
