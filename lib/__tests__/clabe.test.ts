/** S3-04 (A5, QA-S3-04l): mismos vectores y catálogo que board-api (SHA-256 verificado). */
import { createHash } from "crypto";
import { readFileSync } from "fs";
import { join } from "path";
import { bankForClabe, checkClabe, clabeMessage, last4, maskClabe, normalizeClabe } from "../clabe";

const VECTORS_SHA256 = "0a5bbba573c14b7a8d3932fc9c8f2e3b22f80bb38da8125002d83212006190ed";
const BANKS_SHA256 = "46b78dad6ce8f75c314679443ab19fb721ef1de105434feda3586190a3a661fd";

const sha = (p: string) => createHash("sha256").update(readFileSync(p)).digest("hex");

describe("clabe", () => {
  it("los archivos compartidos no divergen del backend", () => {
    expect(sha(join(__dirname, "clabe-vectors.json"))).toBe(VECTORS_SHA256);
    expect(sha(join(__dirname, "..", "clabe-banks.json"))).toBe(BANKS_SHA256);
  });

  it("vectores", () => {
    const v = JSON.parse(readFileSync(join(__dirname, "clabe-vectors.json"), "utf8"));
    for (const ok of v.valid) {
      expect([ok.clabe, checkClabe(ok.clabe)]).toEqual([ok.clabe, "VALID"]);
      expect(bankForClabe(ok.clabe)).toBe(ok.bank);
    }
    for (const bad of v.invalid) expect([bad.clabe, checkClabe(bad.clabe)]).toEqual([bad.clabe, bad.reason]);
  });

  it("la máscara normaliza lo pegado y agrupa 3-3-11-1", () => {
    expect(normalizeClabe("0321 8000 0118 3597 19")).toBe("032180000118359719");
    expect(normalizeClabe("032-180-000118359719")).toBe("032180000118359719");
    expect(maskClabe("012180001234567899")).toBe("012 180 00123456789 9");
    expect(last4("012180000000000015")).toBe("0015");
    expect(clabeMessage("LENGTH")).toBe("La CLABE debe tener 18 dígitos.");
    expect(clabeMessage("CHECK_DIGIT")).toContain("no es válida");
  });
});
