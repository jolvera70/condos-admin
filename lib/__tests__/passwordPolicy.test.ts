/** S3-16 (D9): misma política que el backend. */
import { passwordProblem, utf8Bytes } from "../passwordPolicy";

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
  it("S4-01 (ARQ-28): máximo 72 bytes UTF-8, igual que el backend", () => {
    expect(utf8Bytes("añ")).toBe(3);
    expect(utf8Bytes("\u{1F600}")).toBe(4);
    expect(passwordProblem("ab".repeat(36))).toBeNull(); // 72 bytes
    expect(passwordProblem("ab".repeat(36) + "c")).toContain("72 bytes"); // 73
    expect(passwordProblem("añ".repeat(24))).toBeNull(); // 48 caracteres = 72 bytes
    expect(passwordProblem("añ".repeat(24) + "a")).toContain("72 bytes"); // 73 bytes
  });
});
