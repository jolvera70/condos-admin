// lib/download.ts — S8-03 (ARQ-25): descarga autenticada de archivos generados por la API (PDF del reporte de
// trabajo, CSV de reportes). Siempre con el token en la cabecera → blob; nunca enlaces públicos ni token en la URL.
// Web: <a download> con un object URL temporal. Nativo: archivo en caché + hoja de compartir (patrón downloadToDevice).
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";
import { BASE } from "./api";
import { useApp } from "./store";

type HttpError = Error & { status?: number };

/** Nombre seguro para guardar (sin rutas ni caracteres raros). */
export function safeFileName(name: string): string {
  const clean = name.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  return clean || "archivo";
}

/** GET autenticado de `path` (relativo a la API, p. ej. "/board/boards/x/work-report/pdf?…") y guarda `fileName`. */
export async function downloadAuthed(path: string, fileName: string): Promise<void> {
  const token = useApp.getState().token;
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  const name = safeFileName(fileName);
  if (Platform.OS === "web") {
    const res = await fetch(`${BASE}${path}`, { headers });
    if (!res.ok) {
      const err: HttpError = new Error(`HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return;
  }
  const dest = `${FileSystem.cacheDirectory}${name}`;
  const res = await FileSystem.downloadAsync(`${BASE}${path}`, dest, { headers });
  if (res.status < 200 || res.status >= 300) {
    const err: HttpError = new Error(`HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(res.uri, { dialogTitle: "Guardar o compartir" });
}
