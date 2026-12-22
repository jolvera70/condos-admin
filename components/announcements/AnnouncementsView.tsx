// components/announcements/AnnouncementsView.tsx — UI-PERSONAL V-2 (ui-op-cond.md): comunicados de un condominio,
// una sola vista con `mode`. Operativo: publicar y editar. Administrador / supervisor: además archivar (con
// confirmación) y la pestaña Archivados (una sola carga con includeArchived). Condómino (PR 2): solo lectura.
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { View } from "react-native";
import { Banner, Button, Card, Dialog, EmptyState, ErrorState, LoadingState, PageHeader, Tabs, space, useToast } from "@/theme";
import { AnnouncementCard } from "./AnnouncementCard";
import { AnnouncementDto, AnnouncementFormDialog } from "./AnnouncementFormDialog";
import { BoardForbidden } from "../boards/useBoardScope";
import { ActionsButton, RowMenu, useRowMenu } from "../boards/RowMenu";
import type { ViewHeader } from "../boards/ScopedScreen";
import { apiAuth } from "../../lib/api";
import { permsFor } from "../../lib/staffPermissions";
import { useSource } from "../../lib/useSource";

export type AnnouncementsMode = "operativo" | "admin" | "condomino";
type Tab = "active" | "archived";

export function AnnouncementsView({ orgId, boardId, boardName, mode, canUseFiles, header, subtitle }: {
  orgId: string; boardId: string; boardName: string; mode: AnnouncementsMode; canUseFiles: boolean; header: ViewHeader;
  /** El condómino lo arma con su unidad ("… · Unidad X"). */
  subtitle?: string;
}) {
  const staff = mode !== "condomino";
  const perms = mode === "condomino" ? null : permsFor(mode);
  const canPublish = !!perms?.publishAnnouncement;
  const seeArchived = !!perms?.seeArchivedAnnouncements;
  const toast = useToast();
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const tab: Tab = seeArchived && params.tab === "archived" ? "archived" : "active";

  const src = useSource<AnnouncementDto[]>(boardId ? `${boardId}:${mode}` : null, async () => {
    const raw: any = await apiAuth(`/board/boards/${encodeURIComponent(boardId)}/announcements${seeArchived ? "?includeArchived=true" : ""}`, "GET");
    return (Array.isArray(raw) ? raw : raw?.content ?? []).map((a: any) => ({ ...a, id: String(a.id) }));
  }, "announcements");
  const [archivedIds, setArchivedIds] = useState<Set<string>>(new Set());
  React.useEffect(() => setArchivedIds(new Set()), [src.data]);
  const all = useMemo(() => (src.data ?? [])
    .map((a) => (archivedIds.has(a.id) ? { ...a, status: "ARCHIVED" } : a))
    .sort((x, y) => Date.parse(y.createdAt ?? "") - Date.parse(x.createdAt ?? "") || 0), [src.data, archivedIds]);
  const active = all.filter((a) => a.status !== "ARCHIVED");
  const archived = all.filter((a) => a.status === "ARCHIVED");
  const rows = tab === "archived" ? archived : active;

  const [form, setForm] = useState<{ editing: AnnouncementDto | null } | null>(null);
  const [archiving, setArchiving] = useState<AnnouncementDto | null>(null);
  const [busy, setBusy] = useState(false);
  const menu = useRowMenu<AnnouncementDto>();

  const confirmArchive = async () => {
    if (!archiving || busy) return;
    setBusy(true);
    try {
      await apiAuth(`/board/announcements/${encodeURIComponent(archiving.id)}/archive`, "PATCH");
      setArchivedIds((s) => new Set(s).add(archiving.id));
      setArchiving(null);
      toast.show("Comunicado archivado");
    } catch (e: any) {
      console.warn("[AnnouncementsView] falló archivar", e?.status ?? "");
      toast.show(e?.status === 403 ? "No tienes permiso para hacer este cambio." : "No pudimos archivar el comunicado. Inténtalo de nuevo.", "error");
    } finally {
      setBusy(false);
    }
  };

  const menuItems = (a: AnnouncementDto) => [
    { label: "Editar", icon: "create-outline" as const, testID: `announcement-edit-${a.id}`, onPress: () => setForm({ editing: a }) },
    { label: "Archivar", icon: "archive-outline" as const, tone: "danger" as const, testID: `announcement-archive-${a.id}`, onPress: () => setArchiving(a) },
  ];
  const actionFor = (a: AnnouncementDto) => {
    if (!staff || a.status === "ARCHIVED" || !canPublish) return undefined;
    if (perms?.archiveAnnouncement) {
      return <ActionsButton menu={menu} rowKey={a.id} item={a} count={2} label={a.title || "comunicado"} testID={`announcement-menu-${a.id}`} />;
    }
    return <Button testID={`announcement-edit-${a.id}`} label="Editar" icon="create-outline" variant="ghost"
      accessibilityLabel={`Editar ${a.title ?? "comunicado"}`} onPress={() => setForm({ editing: a })} />;
  };

  const body = () => {
    if (src.error === "forbidden" && mode === "admin") return <BoardForbidden />;
    if (src.error && !src.data) return <Card><ErrorState testID="announcements-error" message="No pudimos cargar los comunicados." onRetry={src.reload} /></Card>;
    if (!src.data) return <LoadingState testID="announcements-loading" variant="cards" rows={3} />;
    return (
      <View style={{ gap: space[4] }}>
        {mode === "operativo" && !canUseFiles ? (
          <Banner testID="op-files-scope-banner" tone="info" message={`En ${boardName} no tienes tareas asignadas: puedes registrar, pero no adjuntar ni abrir archivos.`} />
        ) : null}
        {seeArchived && (archived.length > 0 || tab === "archived") ? (
          <Tabs<Tab> value={tab} onChange={(v) => router.setParams({ tab: v } as any)} items={[
            { value: "active", label: "Publicados", count: active.length, testID: "announcements-tab-active" },
            { value: "archived", label: "Archivados", count: archived.length, testID: "announcements-tab-archived" },
          ]} />
        ) : null}
        {rows.length === 0 ? (
          <Card>
            {staff ? (
              <EmptyState testID="announcements-empty" icon="megaphone-outline"
                title={tab === "archived" ? "No hay comunicados archivados" : `Aún no hay comunicados en ${boardName}`}
                action={canPublish && tab === "active" ? { label: "Nuevo comunicado", onPress: () => setForm({ editing: null }) } : undefined} />
            ) : (
              <EmptyState testID="announcements-empty" icon="megaphone-outline" title="Aún no hay comunicados"
                description="Aquí verás los avisos que publique la administración." />
            )}
          </Card>
        ) : rows.map((a) => (
          <AnnouncementCard key={a.id} a={a} lines={staff ? 4 : 6} canOpenFiles={canUseFiles} showNew={!staff} action={actionFor(a)} />
        ))}
      </View>
    );
  };

  return (
    <>
      <PageHeader title="Comunicados" subtitle={subtitle ?? `Avisos para los condóminos de ${boardName}.`} breadcrumb={header.breadcrumb}
        actions={<>{header.actionsLeft}{canPublish ? <Button testID="announcement-create" label="Nuevo comunicado" icon="add" onPress={() => setForm({ editing: null })} /> : null}</>} />
      {body()}
      <RowMenu menu={menu} testID="announcement-menu" items={menuItems} title={(a) => a.title || "Comunicado"} />
      {staff ? (
        <AnnouncementFormDialog visible={!!form} editing={form?.editing ?? null} orgId={orgId} boardId={boardId} canUseFiles={canUseFiles}
          onClose={() => setForm(null)}
          onSaved={(edited) => { setForm(null); toast.show(edited ? "Cambios guardados" : "Comunicado publicado"); src.reload(); }} />
      ) : null}
      <Dialog visible={!!archiving} destructive testID="announcement-archive-dialog" title={`¿Archivar “${archiving?.title ?? ""}”?`}
        onClose={() => setArchiving(null)}
        primary={{ label: "Archivar", onPress: confirmArchive, loading: busy, testID: "announcement-archive-confirm" }}
        secondary={{ label: "Cancelar", onPress: () => setArchiving(null) }}>
        Los condóminos dejarán de verlo. Seguirá disponible en la pestaña Archivados.
      </Dialog>
    </>
  );
}
