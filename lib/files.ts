// lib/files.ts
// S2-04 (SEC-04): único punto del frontend que habla con /files.
// - La KEY la genera el servidor (orgs/{orgId}/{purpose}/...): el cliente nunca arma rutas.
// - Subida: POST /files multipart con orgId/purpose/unitId/boardId.
// - Descarga: GET /files/{key} con el token (fetch → blob). Nada de <img src> ni visores de terceros.
import * as FileSystem from "expo-file-system/legacy";
import { Platform } from "react-native";
import { BASE } from "./api";

export type FilePurpose =
  | "payment-receipt"
  | "expense-receipt"
  | "announcement"
  | "task-attachment"
  | "charge-act";

/** Tipos aceptados por el servidor (magic bytes). DOC (Word 97) ya no se acepta. */
export const ACCEPTED_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export type LocalFile = {
  uri: string;
  name: string;
  mimeType?: string;
  size?: number;
  webFile?: File;
};

export type StoredFile = {
  key: string;
  fileName: string;
  contentType: string;
  size: number;
};

export type UploadParams = {
  orgId: string;
  purpose: FilePurpose;
  unitId?: string;
  boardId?: string;
  file: LocalFile;
  token: string | null | undefined;
};

/** Error de subida con el estado HTTP, para que cada pantalla pueda dar un mensaje propio (S9-REV-03). */
export class UploadError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "UploadError";
    this.status = status;
  }
}

/** S9-REV-03 (S9-06): el OPERATIVO solo sube archivos a condominios donde tiene tareas asignadas; el servidor responde 403. */
export const OPERATOR_UPLOAD_FORBIDDEN = "Solo puedes subir archivos a condominios donde tienes tareas asignadas.";

/** true si la subida falló con 403 (permiso). */
export function isUploadForbidden(e: unknown): boolean {
  return (e as { status?: unknown } | null)?.status === 403;
}

function uploadErrorMessage(status: number): string {
  if (status === 413) return "El archivo excede 10 MB.";
  if (status === 400) return "Tipo de archivo no permitido (PDF, PNG, JPEG, WEBP o DOCX).";
  if (status === 403) return "No tienes permiso para subir este archivo.";
  if (status === 401) return "Tu sesión expiró. Vuelve a iniciar sesión.";
  return `Subida falló (${status}).`;
}

export async function uploadFile(p: UploadParams): Promise<StoredFile> {
  if (p.file.size && p.file.size > MAX_FILE_BYTES) throw new UploadError(413, uploadErrorMessage(413));
  const url = `${BASE}/files`;
  const fields: Record<string, string> = { orgId: p.orgId, purpose: p.purpose };
  if (p.unitId) fields.unitId = p.unitId;
  if (p.boardId) fields.boardId = p.boardId;
  const auth: Record<string, string> = p.token ? { Authorization: `Bearer ${p.token}` } : {};

  let status: number;
  let text: string;
  if (Platform.OS === "web") {
    if (!p.file.webFile) throw new Error("No se pudo leer el archivo seleccionado (web).");
    const form = new FormData();
    Object.entries(fields).forEach(([k, v]) => form.append(k, v));
    form.append("file", p.file.webFile, p.file.name);
    // Sin Content-Type explícito: el navegador pone el boundary del multipart.
    const resp = await fetch(url, { method: "POST", headers: auth, body: form });
    status = resp.status;
    text = await resp.text();
  } else {
    const result = await FileSystem.uploadAsync(url, p.file.uri, {
      httpMethod: "POST",
      uploadType: FileSystem.FileSystemUploadType.MULTIPART,
      fieldName: "file",
      mimeType: p.file.mimeType,
      parameters: fields,
      headers: auth,
    });
    status = result.status;
    text = result.body;
  }
  if (status !== 201 && status !== 200) throw new UploadError(status, uploadErrorMessage(status));
  const json = JSON.parse(text);
  return {
    key: String(json.key),
    fileName: String(json.fileName ?? p.file.name),
    contentType: String(json.contentType ?? ""),
    size: Number(json.size ?? 0),
  };
}

/** Descarga autenticada como Blob (para previsualizar imágenes con URL.createObjectURL). */
export async function fetchFileBlob(key: string, token: string | null | undefined): Promise<Blob> {
  const res = await fetch(`${BASE}/files/${key}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new Error(res.status === 403 ? "No tienes acceso a este archivo." : `No se pudo abrir el archivo (${res.status})`);
  }
  return res.blob();
}

/** Abre un archivo ya subido en una pestaña nueva (web). El servidor lo entrega como attachment. */
export async function openFile(key: string, token: string | null | undefined): Promise<void> {
  if (Platform.OS !== "web") {
    throw new Error("Ver archivos adjuntos desde móvil aún no está soportado, ábrelo desde la versión web.");
  }
  const blob = await fetchFileBlob(key, token);
  const blobUrl = URL.createObjectURL(blob);
  window.open(blobUrl, "_blank");
  setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
}

/** URL de la API para una key (solo para descargas autenticadas: fetch/blob con token). */
export function fileUrl(key: string): string {
  return `${BASE}/files/${key}`;
}
