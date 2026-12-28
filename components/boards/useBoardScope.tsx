// components/boards/useBoardScope.tsx — UI-PERSONAL (ui-op-cond.md §3.1–3.2): de dónde sale el condominio de cada
// vista. Operativo: selector compartido (OperatorBoardPicker) y ?boardId. Administrador / supervisor: la ruta
// `(company)/board-x?boardId&orgId&boardName`, con migas "Condominios › {nombre}". La vista no sabe de dónde viene.
// El orgId siempre es el de la sesión (el servidor valida el condominio contra el JWT).
import { useLocalSearchParams, useRouter } from "expo-router";
import React from "react";
import { Banner, Card, EmptyState, ErrorState, LoadingState } from "@/theme";
import { OperatorBoardPicker } from "../operator/OperatorBoardPicker";
import { useOperatorBoards, type OperatorBoards } from "../operator/useOperatorBoards";
import { useActiveOrg } from "../admin/useActiveOrg";

export type ScopeRole = "operativo" | "admin";
export type BoardScope = {
  role: ScopeRole;
  orgId: string;
  boardId: string;
  boardName: string;
  /** Migas (solo admin). */
  breadcrumb?: { label: string; onPress?: () => void }[];
  /** Lo que va a la izquierda de la primaria en el encabezado (operativo: el selector). */
  actionsLeft?: React.ReactNode;
  canUseFiles: (boardId: string) => boolean;
  /** Si existe, se muestra EN LUGAR de la vista (falta condominio, cargando o error). */
  gate?: React.ReactNode;
  ob?: OperatorBoards;
};

export function useBoardScope(role: ScopeRole): BoardScope {
  const router = useRouter();
  const params = useLocalSearchParams<{ boardId?: string; boardName?: string }>();
  const ob = useOperatorBoards(role === "operativo");
  // UI-SUPERADMIN (§2.2): la empresa activa. Para cualquier rol que no sea superadmin es la de su sesión (como antes).
  const active = useActiveOrg();

  if (role === "operativo") {
    let gate: React.ReactNode | undefined;
    if (ob.error) gate = <Card><ErrorState testID="op-boards-error" message="No pudimos cargar los condominios." onRetry={ob.reload} /></Card>;
    else if (ob.loading) gate = <Card padding="none"><LoadingState testID="op-boards-loading" variant="list" rows={4} /></Card>;
    else if (ob.boards.length === 0) {
      gate = <Card><EmptyState testID="op-no-boards" icon="business-outline" title="Aún no hay condominios"
        description="Cuando la administración dé de alta un condominio, aparecerá aquí." /></Card>;
    }
    return {
      role, orgId: ob.orgId, boardId: ob.boardId, boardName: ob.board?.name ?? "Condominio",
      actionsLeft: ob.boards.length ? <OperatorBoardPicker ob={ob} /> : undefined,
      canUseFiles: ob.canUseFiles, gate, ob,
    };
  }

  const boardId = params.boardId ? String(params.boardId) : "";
  const boardName = params.boardName ? String(params.boardName) : "Condominio";
  const goBoards = () => router.push("/(company)/boards" as any);
  const gate = active.gate ?? (boardId ? undefined : (
    <Card><EmptyState testID="admin-no-board" icon="business-outline" title="Elige un condominio"
      description="Abre esta sección desde el menú de un condominio." action={{ label: "Ir a Condominios", onPress: goBoards }} /></Card>
  ));
  return {
    role, orgId: active.orgId, boardId, boardName,
    breadcrumb: [...(active.crumbs ?? []), { label: "Condominios", onPress: goBoards }, { label: boardName }],
    canUseFiles: () => true, gate,
  };
}

/** OC-10: 403 del condominio en las pantallas del administrador / supervisor (sin "Reintentar"). */
export function BoardForbidden() {
  return <Card><BoardForbiddenContent /></Card>;
}

/** S10-04 (ARQ-51): el mismo estado sin `Card`, para pantallas que ya están dentro de una. Nunca ofrece "Reintentar". */
export function BoardForbiddenContent() {
  const router = useRouter();
  return (
    <EmptyState testID="admin-board-forbidden" icon="lock-closed-outline" title="No tienes acceso a este condominio."
      description="Si necesitas verlo, pídelo al administrador de tu empresa."
      action={{ label: "Ir a Condominios", onPress: () => router.push("/(company)/boards" as any) }} />
  );
}

/** §3.2: el operativo puede registrar en todos los condominios, pero solo usar archivos donde tiene tareas. */
/** OC-REV-08: un solo texto para el Banner de alcance de archivos del operativo. */
export const filesScopeText = (boardName: string) => `En ${boardName} no tienes tareas asignadas: puedes registrar, pero no adjuntar ni abrir archivos.`;

export function FilesScopeBanner({ scope }: { scope: BoardScope }) {
  if (scope.role !== "operativo" || !scope.boardId || scope.canUseFiles(scope.boardId)) return null;
  return <Banner testID="op-files-scope-banner" tone="info" message={filesScopeText(scope.boardName)} />;
}

/** Texto de S9-07 para el AttachmentField deshabilitado. */
export { OPERATOR_UPLOAD_FORBIDDEN as NO_TASKS_FILES } from "../../lib/files";
