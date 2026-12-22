// lib/operatorBoards.ts — UI-PERSONAL (ui-op-cond.md OC-5, §3.1): reglas puras del selector de condominio del operativo.
// El servidor deja al OPERATIVO registrar en todos los condominios de su org, pero solo subir y abrir archivos donde
// tiene una tarea suya no archivada (JwtAuth.hasAssignedTaskOnBoard, S9-06). Aquí se replica esa regla para
// deshabilitar antes de intentar; el servidor sigue decidiendo (403 → Toast de S9-07).

export type OpBoard = { id: string; name: string };
export type OpTask = { boardId?: string | null; status?: string | null };

/** Condominios donde el operativo tiene al menos una tarea suya que no está archivada. */
export function boardsWithTasks(tasks: OpTask[] | null): Set<string> {
  return new Set((tasks ?? []).filter((t) => t.boardId && t.status !== "ARCHIVED").map((t) => String(t.boardId)));
}

/** `tasks === null` (no se pudieron cargar) → true: decide el servidor. */
export function canUseFilesOn(boardId: string, tasks: OpTask[] | null): boolean {
  if (tasks === null) return true;
  return boardsWithTasks(tasks).has(boardId);
}

/** Primero los condominios con tareas y luego los demás; A–Z dentro de cada grupo. */
export function orderOperatorBoards(boards: OpBoard[], tasks: OpTask[] | null): { board: OpBoard; withTasks: boolean }[] {
  const mine = boardsWithTasks(tasks);
  const az = (a: OpBoard, b: OpBoard) => a.name.localeCompare(b.name, "es", { sensitivity: "base" });
  const withT = boards.filter((b) => mine.has(b.id)).sort(az).map((board) => ({ board, withTasks: true }));
  const rest = boards.filter((b) => !mine.has(b.id)).sort(az).map((board) => ({ board, withTasks: false }));
  return [...withT, ...rest];
}

/** Selección inicial: ?boardId → el recordado → el primero con tareas → el primero A–Z. Solo ids que existan. */
export function initialOperatorBoard(boards: OpBoard[], tasks: OpTask[] | null, fromUrl?: string | null, remembered?: string | null): string {
  const exists = (id?: string | null) => !!id && boards.some((b) => b.id === id);
  if (exists(fromUrl)) return String(fromUrl);
  if (exists(remembered)) return String(remembered);
  return orderOperatorBoards(boards, tasks)[0]?.board.id ?? "";
}
