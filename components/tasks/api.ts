// components/tasks/api.ts — S7: contrato de tareas, evidencia y comentarios (board-api) y la subida de archivos
// que ya existía en (ops)/tasks.tsx (uploadTaskFile + completeAttachment, S2-04). No se reescribe la subida:
// se mueve aquí para que la usen el administrador y el operativo.
import { apiAuth } from "@/lib/api";
import { fetchFileBlob, fileUrl, uploadFile, type LocalFile } from "@/lib/files";
import { useApp } from "@/lib/store";
import type { TaskStatus } from "@/theme";
import * as FileSystem from "expo-file-system/legacy";
import * as MediaLibrary from "expo-media-library";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";

export type TaskDto = {
  id: string;
  boardId: string;
  orgId?: string;
  title: string;
  description?: string | null;
  assigneeId?: string | null;
  /** "YYYY-MM-DD" (fecha de negocio). */
  dueDate?: string | null;
  status: TaskStatus | (string & {});
  reportedBy?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  /** BE-4: cuándo pasó a DONE. */
  completedAt?: string | null;
};

export type EvidencePhase = "BEFORE" | "AFTER";

export type AttachmentDto = {
  id: string;
  key: string;
  contentType: string;
  size?: number;
  url?: string;
  /** BE-1 */
  createdAt?: string | null;
  createdBy?: string | null;
  /** BE-2: null = "Otros archivos". */
  phase?: EvidencePhase | null;
  /** S8-01 (BE-8.3): qué puede hacer el usuario actual; lo calcula el servidor (el FE no duplica reglas). */
  permissions?: { remove: boolean; reasonRequired: boolean; changePhase: boolean } | null;
};

/** S8-01 (BE-8.4): movimiento de evidencia en la bitácora de la tarea. */
export type TaskEventDto = {
  id: string;
  type: "EVIDENCE_REMOVED" | "EVIDENCE_PHASE_CHANGED" | "ASSIGNEE_CLEARED" | (string & {});
  at: string;
  actorId?: string | null;
  /** Nombre para mostrar resuelto por el servidor (nunca correo ni id). */
  actorName?: string | null;
  attachmentId?: string | null;
  phase?: EvidencePhase | null;
  fromPhase?: EvidencePhase | null;
  toPhase?: EvidencePhase | null;
  reason?: string | null;
  byAuthor?: boolean;
};

export type CommentDto = {
  id: string;
  taskId: string;
  authorId?: string | null;
  text: string;
  /** epoch ms (board-api) */
  createdAt?: number | string | null;
};

export type StaffUser = { id: string; name: string; role?: string };

const enc = encodeURIComponent;
const list = <T,>(raw: any): T[] => (Array.isArray(raw) ? raw : raw?.content ?? []);

/* ----------------------------- tareas ----------------------------- */

export async function listBoardTasks(boardId: string): Promise<TaskDto[]> {
  // size=1000 ya existente: los KPIs se calculan en el cliente sobre la lista (§D7.4).
  return list<TaskDto>(await apiAuth(`/board/boards/${enc(boardId)}/tasks?page=0&size=1000&sortBy=createdAt&dir=DESC`, "GET"));
}

export async function listMyTasks(orgId: string): Promise<TaskDto[]> {
  return list<TaskDto>(await apiAuth(`/board/tasks?orgId=${enc(orgId)}&assigneeId=me&page=0&size=200`, "GET"));
}

export type TaskPage = { content: TaskDto[]; totalElements: number; last: boolean };

/** TAREAS-ORG: todas las tareas de la org (ADMINISTRADOR / SUPERVISOR; el supervisor solo recibe sus condominios). */
export async function listOrgTasks(orgId: string, f: {
  boardId?: string; assigneeId?: string; unassigned?: boolean; status?: string[]; overdue?: boolean; q?: string;
  page?: number; size?: number; sortBy?: string; dir?: "ASC" | "DESC";
}): Promise<TaskPage> {
  const p = new URLSearchParams({ orgId, page: String(f.page ?? 0), size: String(f.size ?? 50), sortBy: f.sortBy ?? "createdAt", dir: f.dir ?? "DESC" });
  if (f.boardId) p.set("boardId", f.boardId);
  if (f.unassigned) p.set("unassigned", "true");
  else if (f.assigneeId) p.set("assigneeId", f.assigneeId);
  if (f.overdue) p.set("overdue", "true");
  else if (f.status?.length) p.set("status", f.status.join(","));
  if (f.q?.trim()) p.set("q", f.q.trim());
  const raw: any = await apiAuth(`/board/tasks/org?${p.toString()}`, "GET");
  const content = list<TaskDto>(raw);
  return { content, totalElements: Number(raw?.totalElements ?? content.length), last: raw?.last ?? true };
}

export async function getTask(id: string): Promise<TaskDto> {
  return (await apiAuth(`/board/tasks/${enc(id)}`, "GET")) as TaskDto;
}

export async function createTask(boardId: string, body: { title: string; description?: string; assigneeId?: string; dueDate?: string }): Promise<TaskDto> {
  return (await apiAuth(`/board/boards/${enc(boardId)}/tasks`, "POST", body)) as TaskDto;
}

/** El DTO de update recibe la fecha como Instant: "YYYY-MM-DDT00:00:00Z" (§D7.5). */
export async function updateTask(id: string, body: { title: string; description?: string; assigneeId?: string; dueDate?: string }): Promise<TaskDto> {
  return (await apiAuth(`/board/tasks/${enc(id)}`, "PUT", {
    title: body.title,
    description: body.description ?? "",
    assigneeId: body.assigneeId || undefined,
    dueDate: body.dueDate ? `${body.dueDate}T00:00:00Z` : undefined,
  })) as TaskDto;
}

export async function changeTaskStatus(id: string, status: TaskStatus): Promise<TaskDto> {
  return (await apiAuth(`/board/tasks/${enc(id)}/status`, "PATCH", { status })) as TaskDto;
}

/* ------------------------ evidencia y comentarios ------------------------ */

export async function listAttachments(boardId: string, taskId: string): Promise<AttachmentDto[]> {
  return list<AttachmentDto>(await apiAuth(`/board/${enc(boardId)}/tasks/${enc(taskId)}/attachments?page=0&size=100`, "GET"));
}

export async function listComments(boardId: string, taskId: string): Promise<CommentDto[]> {
  return list<CommentDto>(await apiAuth(`/board/${enc(boardId)}/tasks/${enc(taskId)}/comments?page=0&size=100`, "GET"));
}

/** BE-3: el autor lo pone el servidor desde el JWT; el body solo lleva el texto. */
export async function postComment(boardId: string, taskId: string, text: string): Promise<CommentDto> {
  return (await apiAuth(`/board/${enc(boardId)}/tasks/${enc(taskId)}/comments`, "POST", { text })) as CommentDto;
}

/* ------------------- S8-01: quitar / mover evidencia y bitácora ------------------- */

/** BE-8.1: retira la evidencia (borrado lógico). Sin motivo si la quita su autor con la tarea abierta. */
export async function removeAttachment(boardId: string, taskId: string, attachmentId: string, reason?: string): Promise<void> {
  await apiAuth(`/board/${enc(boardId)}/tasks/${enc(taskId)}/attachments/${enc(attachmentId)}/remove`, "POST",
    reason ? { reason } : {});
}

/** BE-8.2: mueve una foto entre Antes y Después. */
export async function changeAttachmentPhase(boardId: string, taskId: string, attachmentId: string, phase: EvidencePhase): Promise<AttachmentDto> {
  return (await apiAuth(`/board/${enc(boardId)}/tasks/${enc(taskId)}/attachments/${enc(attachmentId)}`, "PATCH", { phase })) as AttachmentDto;
}

export async function listTaskEvents(boardId: string, taskId: string): Promise<TaskEventDto[]> {
  return list<TaskEventDto>(await apiAuth(`/board/${enc(boardId)}/tasks/${enc(taskId)}/events`, "GET"));
}

/** Código de negocio de un error de board-api ({code} en el cuerpo) o el estado HTTP. */
export function errorInfo(e: any): { status?: number; code?: string } {
  let code: string | undefined;
  try { code = JSON.parse(String(e?.message ?? ""))?.code; } catch { code = undefined; }
  return { status: typeof e?.status === "number" ? e.status : undefined, code };
}

/* ------------------- subida (la de (ops)/tasks.tsx, S2-04) ------------------- */

const getToken = () => useApp.getState().token;

// S2-04: ya no hay URL pre-firmada. La subida es POST /files (purpose=task-attachment, key del servidor)
// y después complete, que valida que la key sea de la org del board.
export async function uploadTaskFile(orgId: string, boardId: string, file: LocalFile) {
  return uploadFile({ orgId, purpose: "task-attachment", boardId, file, token: getToken() });
}

export async function completeAttachment(boardId: string, taskId: string, key: string, contentType: string, size: number,
  phase?: EvidencePhase | null): Promise<AttachmentDto> {
  return (await apiAuth(`/board/${enc(boardId)}/tasks/${enc(taskId)}/attachments/complete`, "POST",
    { key, contentType, size, ...(phase ? { phase } : {}) })) as AttachmentDto;
}

export function guessMimeFromName(name?: string | null): string {
  const ext = name?.split(".").pop()?.toLowerCase();
  switch (ext) {
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "png":
      return "image/png";
    case "webp":
      return "image/webp";
    case "pdf":
      return "application/pdf";
    case "docx":
      return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    default:
      return "application/octet-stream";
  }
}

function filenameFromKeyOrUrl(key?: string, url?: string) {
  const raw = key || url || "archivo";
  const part = raw.split("?")[0];
  const name = part.split("/").pop() || "archivo";
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

export function safeDownloadName(att: Pick<AttachmentDto, "key" | "url" | "contentType">) {
  const base = filenameFromKeyOrUrl(att.key, att.url);
  if (/\.[a-z0-9]{2,5}$/i.test(base)) return base;
  if (att.contentType?.includes("pdf")) return base + ".pdf";
  if (att.contentType?.includes("word")) return base + ".docx";
  return base;
}

/** Abre (web: pestaña nueva con el blob) o descarga/comparte (nativo) un archivo ya subido. */
export async function openOrDownload(att: AttachmentDto): Promise<void> {
  if (Platform.OS === "web") {
    const blob = await fetchFileBlob(att.key, getToken());
    const obj = URL.createObjectURL(blob);
    window.open(obj, "_blank", "noopener");
    setTimeout(() => URL.revokeObjectURL(obj), 60_000);
    return;
  }
  await downloadToDevice(att);
}

/** Descarga en el dispositivo (la de (ops)/tasks.tsx): imágenes a la galería, el resto por compartir. */
export async function downloadToDevice(att: AttachmentDto): Promise<void> {
  const token = getToken();
  const dest = `${FileSystem.cacheDirectory}${safeDownloadName(att)}`;
  const res = await FileSystem.downloadAsync(fileUrl(att.key), dest, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (att.contentType?.startsWith("image/")) {
    const perm = await MediaLibrary.requestPermissionsAsync();
    if (perm.status === "granted") {
      await MediaLibrary.saveToLibraryAsync(res.uri);
      return;
    }
  }
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(res.uri, { dialogTitle: "Guardar o compartir archivo" });
}

/* ------------------------------ personas ------------------------------ */

/** Personas activas de la org con nombre y rol (para mostrar autores); ordenadas por nombre. */
export async function listPeople(orgId: string): Promise<StaffUser[]> {
  const raw = list<any>(await apiAuth(`/user/users?orgId=${enc(orgId)}&status=ACTIVE&size=500`, "GET"));
  const roleOf = (u: any): string | undefined =>
    u.orgs?.find((o: any) => o.orgId === orgId)?.role ?? u.role ?? u.roles?.[0];
  return raw
    .map((u: any) => ({ id: String(u.id ?? u._id), name: String(u.fullName || u.name || u.email || ""), role: roleOf(u) }))
    .filter((u) => u.id && u.name)
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}

const STAFF_ROLES = new Set(["ADMINISTRADOR", "SUPERVISOR", "OPERATIVO"]);
/** Responsables posibles (§D7.5): staff activo (ADMINISTRADOR, SUPERVISOR, OPERATIVO). */
export const onlyStaff = (people: StaffUser[]) => people.filter((u) => !u.role || STAFF_ROLES.has(u.role));
