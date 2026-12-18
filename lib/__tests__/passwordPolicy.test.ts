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
  it("QA ronda 2: el borde es exactamente 10 tras recortar espacios", () => {
    expect(passwordProblem("gatoverde")).toContain("10 caracteres"); // 9
    expect(passwordProblem("  gatoverde  ")).toContain("10 caracteres"); // 9 tras trim
    expect(passwordProblem("gatoverdes")).toBeNull(); // 10
  });
});
