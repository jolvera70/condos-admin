// lib/api.ts
import Constants from "expo-constants";
import { Platform } from "react-native";
import { useApp } from "./store";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
type ApiError = Error & { status?: number };
export const PRIVACY_NOT_ACCEPTED = "PRIVACY_NOT_ACCEPTED";

/**
 * Prioridad para resolver BASE:
 * 1) EXPO_PUBLIC_API_BASE o EXPO_PUBLIC_API (p. ej. http://206.189.69.68/condos/api)
 * 2) (eliminado en S2-12: EXPO_PUBLIC_NGROK_URL)
 * 3) Web: http(s)://{window.location.hostname}:8088/condos/api
 * 4) Expo Go (LAN): http://{LAN_IP}:8088/condos/api  (IP del Metro host)
 * 5) Fallback: http://localhost:8088/condos/api
 */
function resolveBase(): string {
  // 1) Variables completas (recomendado)
  const envFull =
    process.env.EXPO_PUBLIC_API_BASE?.trim() ||
    process.env.EXPO_PUBLIC_API?.trim();
  if (envFull) return envFull.replace(/\/+$/, "");

  // 2) (S2-12) Se eliminó EXPO_PUBLIC_NGROK_URL: el build de prod solo recibe EXPO_PUBLIC_API_BASE.

  // 3) Web: usa el hostname actual pero puerto 8088
  if (Platform.OS === "web" && typeof window !== "undefined") {
    const proto = window.location.protocol === "https:" ? "https" : "http";
    const host = window.location.hostname;
    return `${proto}://${host}:8088/condos/api`;
  }

  // 4) Expo Go / dispositivo físico: toma IP del host (Metro)
  const anyC: any = Constants;
  const hostUri: string | undefined =
    Constants?.expoConfig?.hostUri ||
    anyC?.manifest?.debuggerHost ||
    anyC?.manifest2?.extra?.expoClient?.hostUri;

  if (hostUri) {
    // ejemplos: "192.168.1.25:19000" / "192.168.1.25:8081"
    const ip = hostUri.split(":")[0];
    if (ip && ip !== "localhost" && ip !== "127.0.0.1") {
      return `http://${ip}:8088/condos/api`;
    }
  }

  // 5) Fallback
  return "http://localhost:8088/condos/api";
}

export const BASE = resolveBase();

export async function api(
  path: string,
  method: Method,
  body?: unknown,
  token?: string,
  onAuthError?: () => void,
) {
  const url = `${BASE}${path.startsWith("/") ? path : `/${path}`}`;

  const headers: Record<string, string> = { Accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  // Solo Content-Type si hay body (JSON)
  if (body != null) headers["Content-Type"] = "application/json";

  // ❌ IMPORTANTE: ya NO metemos ngrok-skip-browser-warning aquí
  // if (BASE.includes(".ngrok-free.app")) {
  //   headers["ngrok-skip-browser-warning"] = "true";
  // }

  const res = await fetch(url, {
    method,
    headers,
    body: body != null ? JSON.stringify(body) : undefined,
  });

  // S1-15: solo 401 (token inválido/expirado) cierra sesión. Un 403 es "no tienes
  // permiso para ESTO": se propaga como error al que llama, sin expulsar al usuario.
  if (res.status === 401) onAuthError?.();
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    // S12-06 (S12-REV-02): el servidor exige el aviso de privacidad vigente → la app muestra la PrivacyGate.
    if (res.status === 403 && token && txt.includes(PRIVACY_NOT_ACCEPTED)) useApp.getState().setPrivacyRequired(true);
    const err: ApiError = new Error(txt || res.statusText || `HTTP ${res.status}`);
    (err as any).status = res.status;
    throw err;
  }

  if (res.status === 204) return null;

  const ct = res.headers.get("content-type") || "";
  // S12-02: 202 sin cuerpo (p. ej. POST /auth/password/forgot) = aceptado, nada que leer.
  if (res.status === 202 && !ct.includes("application/json")) return null;
  if (!ct.includes("application/json")) {
    const txt = await res.text().catch(() => "");
    throw new Error(
      `Unexpected response (status ${res.status}): ${ct}\n${txt?.slice(0, 300)}`
    );
  }
  return res.json();
}

/** apiAuth: usa el token del store y hace logout auto SOLO en 401 (S1-15) */
export async function apiAuth(path: string, method: Method, body?: unknown) {
  const { token, setToken } = useApp.getState();
  try {
    return await api(path, method, body, token ?? undefined, () => setToken(null));
  } catch (e: any) {
    if (e?.status === 401) setToken(null);
    throw e;
  }
}

/**
 * login helper. S12-06 (S12-REV-01): ya NO guarda el token en el store: quien llama lo guarda solo después de obtener
 * /auth/me (así nunca hay sesión sin `me`, que dejaría la app sin pasar por la PrivacyGate).
 */
export async function login(email: string, password: string, orgId?: string) {
  return api("/auth/login", "POST", {
    email,
    password,
    ...(orgId ? { orgId } : {}),
  });
}