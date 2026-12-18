// lib/passwordPolicy.ts
// S3-16/S3-17 (D9): misma política que shared-lib `PasswordPolicy` (manda el servidor): mínimo 10 caracteres sin
// reglas de composición, ni contraseñas comunes (lista copiada del backend) ni el correo.
// S4-01 (ARQ-28): máximo 72 bytes UTF-8 (límite de BCrypt), contados sobre la contraseña tal como se envía.
import common from "./common-passwords.json";

const COMMON = new Set<string>((common as string[]).map((w) => w.toLowerCase()));

export const PASSWORD_HELP = "Mínimo 10 caracteres. Puede ser una frase; evita contraseñas comunes y tu correo.";

export const PASSWORD_MAX_BYTES = 72;
export const PASSWORD_TOO_LONG =
  "La contraseña es demasiado larga: admite hasta 72 bytes (72 caracteres sin acentos ni emojis).";

/** Bytes UTF-8 de un texto (sin depender de TextEncoder). */
export function utf8Bytes(s: string): number {
  let n = 0;
  for (const ch of s) {
    const cp = ch.codePointAt(0) ?? 0;
    n += cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
  }
  return n;
}

/** Motivo del rechazo, o null si cumple. Una contraseña vacía devuelve el mensaje de longitud. */
export function passwordProblem(password: string | null | undefined, email?: string | null): string | null {
  const p = (password ?? "").trim();
  if (p.length < 10) return "La contraseña debe tener al menos 10 caracteres.";
  if (utf8Bytes(password ?? "") > PASSWORD_MAX_BYTES) return PASSWORD_TOO_LONG;
  const lower = p.toLowerCase();
  if (COMMON.has(lower) || new Set(lower).size === 1) return "Esa contraseña es muy común. Elige otra.";
  const e = (email ?? "").trim().toLowerCase();
  if (e) {
    const local = e.includes("@") ? e.slice(0, e.indexOf("@")) : e;
    if (lower.includes(e) || (local.length >= 3 && lower.includes(local))) return "La contraseña no puede contener tu correo.";
  }
  return null;
}
