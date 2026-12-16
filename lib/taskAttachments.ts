// lib/taskAttachments.ts
import * as DocumentPicker from "expo-document-picker";
import { apiAuth } from "./api";
import { fileUrl, uploadFile } from "./files";

export type PickedEvidence = {
  uri: string;
  name: string;
  mimeType: string;
  size: number;
  webFile?: File;
};

export type TaskAttachment = {
  id: string;
  key: string;
  contentType: string;
  size: number;
  url: string;
};

/** Abre el selector de imágenes (foto/evidencia) sin subirla todavía — se sube hasta que exista la tarea. */
export async function pickEvidence(): Promise<PickedEvidence | null> {
  const res = await DocumentPicker.getDocumentAsync({
    type: ["image/png", "image/jpeg", "image/webp"],
    copyToCacheDirectory: true,
  });
  if (res.canceled || !res.assets?.[0]) return null;
  const f = res.assets[0];
  return {
    uri: f.uri,
    name: f.name ?? "foto.jpg",
    mimeType: f.mimeType ?? "image/jpeg",
    size: f.size ?? 0,
    webFile: (f as any).file as File | undefined,
  };
}

/**
 * S2-04: sube una evidencia a una tarea existente: POST /files (purpose=task-attachment, key del
 * servidor) → complete (registra el adjunto; el servidor valida que la key sea de la org del board).
 */
export async function uploadEvidence(
  orgId: string,
  boardId: string,
  taskId: string,
  file: PickedEvidence,
  token: string | null | undefined
): Promise<TaskAttachment> {
  const stored = await uploadFile({
    orgId,
    purpose: "task-attachment",
    boardId,
    token,
    file: { uri: file.uri, name: file.name, mimeType: file.mimeType, size: file.size, webFile: file.webFile },
  });

  const completed = await apiAuth(`/board/${boardId}/tasks/${taskId}/attachments/complete`, "POST", {
    key: stored.key,
    contentType: stored.contentType,
    size: stored.size,
  });

  return {
    id: String(completed.id),
    key: String(completed.key),
    contentType: String(completed.contentType),
    size: Number(completed.size ?? 0),
    url: String(completed.url ?? fileUrl(stored.key)),
  };
}
