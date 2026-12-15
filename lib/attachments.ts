// lib/attachments.ts
// S2-04: selector + subida con el endpoint nuevo (lib/files.ts). La key la genera el servidor.
import * as DocumentPicker from "expo-document-picker";
import { ACCEPTED_TYPES, FilePurpose, openFile, uploadFile } from "./files";

export type UploadedFile = {
  fileId: string; // key emitida por el servidor (orgs/{orgId}/{purpose}/...)
  fileName: string;
  contentType: string;
};

export type UploadTarget = {
  orgId: string;
  purpose: FilePurpose;
  unitId?: string;
  boardId?: string;
};

/**
 * Abre el selector de archivos, sube el elegido a board-api (POST /files) y regresa la referencia
 * para guardar junto con el recurso (comunicado, pago, egreso…). Regresa null si se cancela el picker.
 */
export async function pickAndUploadFile(
  target: UploadTarget,
  token: string | null | undefined,
  types: string[] = ACCEPTED_TYPES
): Promise<UploadedFile | null> {
  const res = await DocumentPicker.getDocumentAsync({
    type: types,
    copyToCacheDirectory: true,
  });
  if (res.canceled || !res.assets?.[0]) return null;

  const f = res.assets[0];
  const stored = await uploadFile({
    ...target,
    token,
    file: {
      uri: f.uri,
      name: f.name ?? "archivo",
      mimeType: f.mimeType ?? undefined,
      size: f.size ?? undefined,
      webFile: (f as any).file as File | undefined,
    },
  });
  return { fileId: stored.key, fileName: stored.fileName, contentType: stored.contentType };
}

/** Abre un archivo ya subido (web), descargándolo con el token. */
export async function openUploadedFile(fileId: string, token: string | null | undefined) {
  await openFile(fileId, token);
}
