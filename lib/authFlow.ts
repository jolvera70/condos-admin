// lib/authFlow.ts
// S12-02/03: datos que pasan entre pantallas sin sesión SIN ir en la URL (el router no los guarda en el historial ni
// en logs): el correo escrito en el login para precargar "Recuperar" y el aviso de éxito al volver al login.
// Solo en memoria; se consumen una vez.
import { PASSWORD_TOO_LONG } from "./passwordPolicy";

let prefillEmail: string | null = null;
let loginNotice: { email?: string | null } | null = null;

export function setPrefillEmail(email: string | null) {
  prefillEmail = email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? email.trim().toLowerCase() : null;
}
export function takePrefillEmail(): string | null {
  const e = prefillEmail;
  prefillEmail = null;
  return e;
}

export function setLoginNotice(n: { email?: string | null }) {
  loginNotice = n;
}
export function takeLoginNotice(): { email?: string | null } | null {
  const n = loginNotice;
  loginNotice = null;
  return n;
}

/**
 * Lee el token del fragmento (`#t=...`) y lo QUITA de la barra de direcciones (Diseño §0.2): así no queda en el
 * historial, en capturas ni en el Referer. Se guarda solo en memoria para la pantalla (un segundo montaje, p. ej. al
 * hidratar el export estático, lo vuelve a obtener); `forgetToken()` lo borra al terminar. Solo web; en nativo
 * devuelve null (backlog: deep links).
 */
let heldToken: string | null = null;
export function readTokenFromHash(): string | null {
  if (typeof window === "undefined" || !window.location) return heldToken;
  const hash = window.location.hash || "";
  const m = /(?:^#|&)t=([A-Za-z0-9_-]+)/.exec(hash);
  if (hash) {
    try { window.history.replaceState(window.history.state, "", window.location.pathname); } catch { /* sin history: no pasa nada */ }
  }
  if (m) heldToken = m[1];
  else if (hash) heldToken = null; // fragmento con basura: no se reutiliza uno anterior
  return heldToken;
}
export function forgetToken() {
  heldToken = null;
}

/**
 * Mensaje de la política de contraseña del servidor (S3-16: mismos textos en Java y en lib/passwordPolicy.ts) → el
 * texto conocido, nunca el cuerpo crudo. Si no se reconoce, uno genérico.
 */
export function passwordServerMessage(raw: string | undefined | null): string {
  const s = raw || "";
  const known = [
    "La contraseña debe tener al menos 10 caracteres.",
    PASSWORD_TOO_LONG,
    "Esa contraseña es muy común. Elige otra.",
    "La contraseña no puede contener tu correo.",
  ];
  return known.find((k) => s.includes(k)) ?? "Esa contraseña no cumple la política. Elige otra.";
}
