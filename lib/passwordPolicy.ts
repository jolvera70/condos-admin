// lib/passwordPolicy.ts
// S3-16/S3-17 (D9): misma política que shared-lib `PasswordPolicy` (manda el servidor): 10 a 128 caracteres sin
// reglas de composición, ni contraseñas comunes (lista copiada del backend) ni el correo.
import common from "./common-passwords.json";

const COMMON = new Set<string>((common as string[]).map((w) => w.toLowerCase()));

export const PASSWORD_HELP = "Mínimo 10 caracteres. Puede ser una frase; evita contraseñas comunes y tu correo.";

/** Motivo del rechazo, o null si cumple. Una contraseña vacía devuelve el mensaje de longitud. */
export function passwordProblem(password: string | null | undefined, email?: string | null): string | null {
  const p = (password ?? "").trim();
  if (p.length < 10) return "La contraseña debe tener al menos 10 caracteres.";
  if (p.length > 128) return "La contraseña admite hasta 128 caracteres.";
  const lower = p.toLowerCase();
  if (COMMON.has(lower) || new Set(lower).size === 1) return "Esa contraseña es muy común. Elige otra.";
  const e = (email ?? "").trim().toLowerCase();
  if (e) {
    const local = e.includes("@") ? e.slice(0, e.indexOf("@")) : e;
    if (lower.includes(e) || (local.length >= 3 && lower.includes(local))) return "La contraseña no puede contener tu correo.";
  }
  return null;
}
