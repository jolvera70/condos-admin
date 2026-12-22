// components/operator/useOperatorBoards.ts — UI-PERSONAL (OC-5, §3.1): condominio del operativo compartido entre
// pantallas. Pide en paralelo los condominios de la org y las tareas asignadas al operativo; recuerda la elección
// (zustand, como useSelectedUnitStore) y la refleja en `?boardId=`.
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo } from "react";
import { create } from "zustand";
import { listMyTasks } from "../tasks/api";
import { apiAuth } from "../../lib/api";
import { toBoardItems } from "../../lib/boards";
import { OpBoard, OpTask, canUseFilesOn, initialOperatorBoard, orderOperatorBoards } from "../../lib/operatorBoards";
import { useApp } from "../../lib/store";
import { useSource } from "../../lib/useSource";

export const useOperatorBoardStore = create<{ boardId: string | null; setBoardId: (id: string | null) => void }>((set) => ({
  boardId: null,
  setBoardId: (boardId) => set({ boardId }),
}));

export type OperatorBoards = {
  orgId: string;
  boards: OpBoard[];
  ordered: { board: OpBoard; withTasks: boolean }[];
  boardId: string;
  board: OpBoard | null;
  setBoardId: (id: string) => void;
  canUseFiles: (id: string) => boolean;
  loading: boolean;
  error: "error" | "forbidden" | null;
  reload: () => void;
};

/** `enabled=false` (administrador) → no pide nada. */
export function useOperatorBoards(enabled = true): OperatorBoards {
  const { me } = useApp();
  const orgId = enabled ? String((me as any)?.orgId ?? me?.orgs?.[0]?.orgId ?? "") : "";
  const router = useRouter();
  const params = useLocalSearchParams<{ boardId?: string }>();
  const { boardId: remembered, setBoardId: remember } = useOperatorBoardStore();

  const boardsSrc = useSource<OpBoard[]>(orgId || null, async () =>
    toBoardItems(await apiAuth(`/board/boards?orgId=${encodeURIComponent(orgId)}&page=0&size=200`, "GET"))
      .filter((b) => !b.archived).map((b) => ({ id: b.id, name: b.name })), "operator boards");
  // Si fallan las tareas no se bloquea nada: null = "no sé" → decide el servidor.
  const tasksSrc = useSource<OpTask[] | null>(orgId || null, async () => {
    try { return await listMyTasks(orgId); } catch (e: any) {
      console.warn("[useOperatorBoards] falló listMyTasks", e?.status ?? "");
      return null;
    }
  }, "operator my tasks");

  const boards = boardsSrc.data ?? [];
  const tasks = tasksSrc.loading && !tasksSrc.data ? null : tasksSrc.data ?? null;
  const ordered = useMemo(() => orderOperatorBoards(boards, tasks), [boards, tasks]);
  const ready = !!boardsSrc.data && !tasksSrc.loading;
  const urlId = params.boardId ? String(params.boardId) : null;
  const boardId = ready ? initialOperatorBoard(boards, tasks, urlId, remembered) : "";

  useEffect(() => {
    if (!enabled || !ready || !boardId) return;
    // Solo se recuerda: la URL cambia cuando el operativo elige otro condominio (setBoardId). Escribir ?boardId en la
    // carga inicial volvía a montar la pantalla y cerraba un Dialog recién abierto.
    if (remembered !== boardId) remember(boardId);
  }, [enabled, ready, boardId]); // eslint-disable-line react-hooks/exhaustive-deps

  const setBoardId = useCallback((id: string) => {
    remember(id);
    router.setParams({ boardId: id } as any);
  }, [remember, router]);

  return {
    orgId, boards, ordered, boardId,
    board: boards.find((b) => b.id === boardId) ?? null,
    setBoardId,
    canUseFiles: (id: string) => canUseFilesOn(id, tasks),
    loading: !ready && !boardsSrc.error,
    error: boardsSrc.error,
    reload: () => { boardsSrc.reload(); tasksSrc.reload(); },
  };
}
