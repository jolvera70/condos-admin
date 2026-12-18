// lib/clabe.ts
// S3-04 (A5): validación de CLABE en el cliente. Mismo algoritmo que board-api `payment/Clabe.java` y el mismo
// catálogo (`clabe-banks.json`, copia idéntica verificada por SHA-256 en los tests). Manda el servidor.
import banksFile from "./clabe-banks.json";

export type ClabeResult = "VALID" | "FORMAT" | "LENGTH" | "CHECK_DIGIT" | "UNKNOWN_BANK";

const BANKS: Record<string, string> = (banksFile as { banks: Record<string, string> }).banks;
const WEIGHTS = [3, 7, 1];

/** La máscara: quita espacios y guiones (solo en el cliente; el servidor exige 18 dígitos exactos). */
export function normalizeClabe(input: string): string {
  return (input ?? "").replace(/[\s-]/g, "");
}

/** Visualización 3-3-11-1 mientras se escribe ("012 180 00123456789 9"). */
export function maskClabe(digits: string): string {
  const d = digits.slice(0, 18);
  const parts = [d.slice(0, 3), d.slice(3, 6), d.slice(6, 17), d.slice(17, 18)].filter(Boolean);
  return parts.join(" ");
}

export function checkDigit(digits: string): number {
  let sum = 0;
  for (let i = 0; i < 17; i++) sum += ((digits.charCodeAt(i) - 48) * WEIGHTS[i % 3]) % 10;
  return (10 - (sum % 10)) % 10;
}

export function checkClabe(clabe: string | null | undefined): ClabeResult {
  if (clabe == null) return "LENGTH";
  for (let i = 0; i < clabe.length; i++) {
    const c = clabe.charCodeAt(i);
    if (c < 48 || c > 57) return "FORMAT"; // solo '0'..'9' ASCII (no \d: rechaza dígitos Unicode)
  }
  if (clabe.length !== 18) return "LENGTH";
  if (checkDigit(clabe) !== clabe.charCodeAt(17) - 48) return "CHECK_DIGIT";
  if (!BANKS[clabe.slice(0, 3)]) return "UNKNOWN_BANK";
  return "VALID";
}

export function bankForClabe(clabe: string | null | undefined): string | null {
  if (!clabe || clabe.length < 3) return null;
  return BANKS[clabe.slice(0, 3)] ?? null;
}

export function last4(clabe?: string | null): string {
  return clabe && clabe.length >= 4 ? clabe.slice(-4) : "";
}

/** Mensajes de la especificación de Diseño. */
export function clabeMessage(result: ClabeResult): string {
  switch (result) {
    case "VALID": return "";
    case "LENGTH": return "La CLABE debe tener 18 dígitos.";
    case "FORMAT": return "La CLABE solo lleva números.";
    case "CHECK_DIGIT": return "La CLABE no es válida. Revisa los 18 dígitos.";
    case "UNKNOWN_BANK": return "No reconocemos el banco de esta CLABE; revisa los primeros 3 dígitos.";
  }
}
