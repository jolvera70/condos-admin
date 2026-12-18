// components/tasks/TaskDetail.tsx — S7 (§D7.6): detalle de tarea compartido (mode "admin" | "operativo").
// Escritorio ≥ 1024: dos columnas (principal + lateral 320). Móvil: una columna con el resumen arriba y, para el
// operativo, una barra inferior fija con la acción principal. Evidencia y comentarios se cargan SOLO aquí.
import {
  Banner, Button, Card, color, Dialog, EmptyState, ErrorState, formatDate, initials, layout, LoadingState, PageHeader,
  Screen, space, TaskStatusBadge, type, useToast,
} from "@/theme";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Platform, Text, useWindowDimensions, View } from "react-native";
import { CommentBox, TaskTimeline } from "./Activity";
import {
  changeTaskStatus, getTask, listAttachments, listComments, listTaskEvents, postComment, updateTask,
  type AttachmentDto, type CommentDto, type StaffUser, type TaskDto, type TaskEventDto,
} from "./api";
import { BeforeAfter, EvidenceGallery, useEvidenceUpload, type Group } from "./Evidence";
import { DueBadge } from "./TaskBits";
import { TaskFormDialog } from "./TaskFormDialog";

type Load<T> = { state: "loading" | "error" | "ok"; data: T };

export function TaskDetail({ taskId, mode, orgId, boardName, staff = [], userName, breadcrumb, onChanged }: {
  taskId: string; mode: "admin" | "operativo"; orgId: string; boardName?: string; staff?: StaffUser[];
  userName: (id?: string | null) => string;
  breadcrumb: { label: string; onPress?: () => void }[];
  onChanged?: (t: TaskDto) => void;
}) {
  const { width } = useWindowDimensions();
  const wide = width >= 1024;
  const mobile = width < layout.breakpointMobile;
  const toast = useToast();

  const [task, setTask] = useState<Load<TaskDto | null>>({ state: "loading", data: null });
  const [evidence, setEvidence] = useState<Load<AttachmentDto[]>>({ state: "loading", data: [] });
  const [comments, setComments] = useState<Load<CommentDto[]>>({ state: "loading", data: [] });
  const [movements, setMovements] = useState<Load<TaskEventDto[]>>({ state: "loading", data: [] });
  const [confirm, setConfirm] = useState<null | "done" | "cancel" | "reopen" | "finish" | "finish-no-photo">(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const addRefs = useRef<Partial<Record<Group, () => void>>>({});

  const loadTask = useCallback(async () => {
    setTask({ state: "loading", data: null });
    try { setTask({ state: "ok", data: await getTask(taskId) }); }
    catch (e) { console.error("No se pudo cargar la tarea", e); setTask({ state: "error", data: null }); }
  }, [taskId]);

  const t = task.data;
  const boardId = t?.boardId ?? "";

  const loadEvidence = useCallback(async () => {
    if (!boardId) return;
    setEvidence((x) => ({ ...x, state: "loading" }));
    try { setEvidence({ state: "ok", data: await listAttachments(boardId, taskId) }); }
    catch (e) { console.error("No se pudo cargar la evidencia", e); setEvidence({ state: "error", data: [] }); }
  }, [boardId, taskId]);

  const loadComments = useCallback(async () => {
    if (!boardId) return;
    setComments((x) => ({ ...x, state: "loading" }));
    try { setComments({ state: "ok", data: await listComments(boardId, taskId) }); }
    catch (e) { console.error("No se pudo cargar la actividad", e); setComments({ state: "error", data: [] }); }
  }, [boardId, taskId]);

  // S8-01: bitácora de evidencia; si falla, el resto de la actividad se ve igual.
  const loadMovements = useCallback(async () => {
    if (!boardId) return;
    try { setMovements({ state: "ok", data: await listTaskEvents(boardId, taskId) }); }
    catch (e) { console.error("No se pudo cargar la bitácora de la tarea", e); setMovements({ state: "error", data: [] }); }
  }, [boardId, taskId]);

  useEffect(() => { loadTask(); }, [loadTask]);
  useEffect(() => { loadEvidence(); loadComments(); loadMovements(); }, [loadEvidence, loadComments, loadMovements]);

  const onUploaded = useCallback((a: AttachmentDto) => setEvidence((x) => ({ state: "ok", data: [a, ...x.data] })), []);
  const onReplaced = useCallback((oldId: string, removed: boolean) => {
    if (!removed) return;
    setEvidence((x) => ({ ...x, data: x.data.filter((a) => a.id !== oldId) }));
    void loadMovements();
  }, [loadMovements]);
  const upload = useEvidenceUpload({ orgId, boardId, taskId, onUploaded, onReplaced });
  const setEvidenceItems = useCallback((fn: (xs: AttachmentDto[]) => AttachmentDto[]) =>
    setEvidence((x) => ({ ...x, data: fn(x.data) })), []);

  const setStatus = async (next: "OPEN" | "IN_PROGRESS" | "DONE" | "CANCELED", okMsg: string) => {
    setBusy(true);
    try {
      const updated = await changeTaskStatus(taskId, next);
      const merged = { ...(t as TaskDto), ...(updated ?? {}), status: updated?.status ?? next };
      setTask({ state: "ok", data: merged });
      onChanged?.(merged);
      toast.show(okMsg, "success");
    } catch (e) {
      console.error("No se pudo actualizar la tarea", e);
      toast.show("No pudimos actualizar la tarea.", "error");
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  if (task.state === "loading") return <Screen testID="task-detail"><LoadingState variant="fields" rows={6} /></Screen>;
  if (task.state === "error" || !t) {
    return (
      <Screen testID="task-detail">
        <PageHeader breadcrumb={breadcrumb.slice(0, -1)} title="Tarea" />
        <EmptyState testID="task-not-found" icon="search-outline" title="No encontramos esta tarea"
          description="Puede que se haya eliminado o que ya no tengas acceso."
          action={{ label: "Volver a tareas", onPress: () => breadcrumb[breadcrumb.length - 2]?.onPress?.() }} />
      </Screen>
    );
  }

  const status = String(t.status);
  const active = status === "OPEN" || status === "IN_PROGRESS";
  const readOnly = mode === "operativo" && status === "CANCELED";
  const assignee = t.assigneeId ? userName(t.assigneeId) : null;
  const hasAfter = evidence.data.some((a) => a.phase === "AFTER");

  /* ---------------- acciones ---------------- */
  const adminActions = (
    <View style={{ gap: space[2] }}>
      {active ? (
        <>
          <Button testID="task-edit" variant="secondary" icon="create-outline" label="Editar" onPress={() => setEditing(true)} fullWidth />
          <Button testID="task-mark-done" variant="secondary" icon="checkmark-done" label="Marcar como terminada" onPress={() => setConfirm("done")} fullWidth />
          <Button testID="task-cancel" variant="ghost" tone="danger" icon="close-circle-outline" label="Cancelar tarea" onPress={() => setConfirm("cancel")} fullWidth />
        </>
      ) : status === "DONE" || status === "CANCELED" ? (
        <Button testID="task-reopen" variant="secondary" icon="refresh-outline" label="Reabrir" onPress={() => setConfirm("reopen")} fullWidth />
      ) : null}
    </View>
  );

  const opPrimary = status === "OPEN"
    ? <Button testID="task-primary-action" icon="play" label="Iniciar tarea" loading={busy} fullWidth
        onPress={() => setStatus("IN_PROGRESS", "Tarea iniciada. Toma una foto del antes.")} />
    : status === "IN_PROGRESS"
      ? <Button testID="task-primary-action" icon="checkmark-done" label="Terminar tarea" loading={busy} fullWidth
          onPress={() => setConfirm(hasAfter ? "finish" : "finish-no-photo")} />
      : null;

  /* ---------------- bloques ---------------- */
  const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <View style={{ gap: 2 }}>
      <Text style={[type.caption, { color: color.text.muted }]}>{label}</Text>
      {typeof children === "string" ? <Text style={[type.body, { color: color.text.primary }]}>{children}</Text> : children}
    </View>
  );

  const summary = (
    <Card testID="task-summary" title="Resumen">
      <Row label="Condominio">{boardName || "Condominio"}</Row>
      <Row label="Responsable">
        {assignee ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
            <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: color.action.subtleBg, alignItems: "center", justifyContent: "center" }}>
              <Text style={[type.caption, { color: color.action.subtleText }]}>{initials(assignee)}</Text>
            </View>
            <Text style={[type.body, { color: color.text.primary }]}>{assignee}</Text>
          </View>
        ) : <Text style={[type.body, { color: color.feedback.warning.fg }]}>Sin asignar</Text>}
      </Row>
      <Row label="Fecha límite">
        {!t.dueDate ? "Sin fecha límite" : active ? formatDate(t.dueDate) : `Vencía el ${formatDate(t.dueDate)}`}
      </Row>
      <Row label="Creada">{`${formatDate(t.createdAt)} · por ${t.reportedBy ? userName(t.reportedBy) : "la administración"}`}</Row>
      {status === "DONE" ? <Row label="Terminada">{formatDate(t.completedAt || t.updatedAt)}</Row> : null}
      {mode === "admin" ? adminActions : (wide && opPrimary ? opPrimary : null)}
    </Card>
  );

  const operativoBanner = mode === "operativo" && status === "DONE"
    ? <Banner tone="success" message={`Terminaste esta tarea el ${formatDate(t.completedAt || t.updatedAt)}.`} />
    : mode === "operativo" && status === "CANCELED"
      ? <Banner tone="neutral" message="La administración canceló esta tarea." />
      : null;

  const main = (
    <View style={{ gap: space[4], flex: wide ? 1 : undefined, minWidth: 0 }}>
      {status === "DONE" && evidence.state === "ok" ? <BeforeAfter items={evidence.data} /> : null}
      {operativoBanner}
      <Card title="Descripción">
        <Text style={[type.body, { color: t.description ? color.text.primary : color.text.muted }]}>{t.description || "Sin descripción."}</Text>
      </Card>
      <Card title="Evidencia">
        <EvidenceGallery items={evidence.data} loading={evidence.state === "loading"} error={evidence.state === "error"} onRetry={loadEvidence}
          canUpload={!readOnly} pending={upload.pending} onAdd={upload.add} onRetryUpload={upload.retry} userName={userName} addRefs={addRefs}
          actions={{ boardId, taskId, taskStatus: status, setItems: setEvidenceItems, reload: loadEvidence, onEvent: loadMovements }} />
      </Card>
      <Card title="Actividad">
        {!readOnly ? <CommentBox onSubmit={async (text) => {
          const c = await postComment(boardId, taskId, text);
          setComments((x) => ({ state: "ok", data: [...x.data, c] }));
        }} /> : null}
        {comments.state === "loading" ? <LoadingState rows={2} />
          : comments.state === "error" ? <ErrorState compact testID="task-activity-error" message="No pudimos cargar la actividad." onRetry={loadComments} />
            : <TaskTimeline task={t} comments={comments.data} evidence={evidence.data} userName={userName}
              movements={movements.data} movementsError={movements.state === "error"} />}
      </Card>
    </View>
  );

  const showBar = mode === "operativo" && !wide && !!opPrimary;

  return (
    <View style={{ flex: 1 }}>
      <Screen testID="task-detail">
        <PageHeader breadcrumb={breadcrumb} title={t.title} />
        <View style={{ flexDirection: "row", gap: space[2], flexWrap: "wrap", marginTop: -space[4], marginBottom: space[6] }}>
          <TaskStatusBadge status={status} />
          {active ? <DueBadge dueDate={t.dueDate} status={status} /> : null}
        </View>
        {wide ? (
          <View style={{ flexDirection: "row", gap: space[6], alignItems: "flex-start" }}>
            {main}
            <View style={{ width: 320 }}>{summary}</View>
          </View>
        ) : (
          <View style={{ gap: space[4] }}>
            {summary}
            {main}
          </View>
        )}
        {showBar ? <View style={{ height: 72 }} /> : null}
      </Screen>
      {showBar ? (
        <View style={{ position: Platform.OS === "web" ? ("fixed" as any) : "absolute", left: 0, right: 0, bottom: 0, height: 72,
          backgroundColor: color.bg.surface, borderTopWidth: 1, borderTopColor: color.border.subtle, justifyContent: "center",
          paddingHorizontal: mobile ? layout.pagePaddingMobile : layout.pagePaddingDesktop, zIndex: 10 }}>
          {opPrimary}
        </View>
      ) : null}

      {/* Diálogos del administrador */}
      <Dialog visible={confirm === "done"} title="¿Marcar como terminada?" onClose={() => setConfirm(null)}
        secondary={{ label: "Volver", onPress: () => setConfirm(null) }}
        primary={{ label: "Marcar como terminada", loading: busy, onPress: () => setStatus("DONE", "Tarea terminada"), testID: "task-confirm-done" }}>
        La tarea quedará como terminada a nombre de la administración.
      </Dialog>
      <Dialog visible={confirm === "cancel"} destructive title="¿Cancelar esta tarea?" onClose={() => setConfirm(null)}
        secondary={{ label: "Volver", onPress: () => setConfirm(null) }}
        primary={{ label: "Cancelar tarea", loading: busy, onPress: () => setStatus("CANCELED", "Tarea cancelada"), testID: "task-confirm-cancel" }}>
        Dejará de aparecer en las tareas activas del responsable. Podrás reabrirla después.
      </Dialog>
      <Dialog visible={confirm === "reopen"} title="¿Reabrir la tarea?" onClose={() => setConfirm(null)}
        secondary={{ label: "Volver", onPress: () => setConfirm(null) }}
        primary={{ label: "Reabrir", loading: busy, onPress: () => setStatus("OPEN", "Tarea reabierta"), testID: "task-confirm-reopen" }}>
        Volverá a Pendiente y aparecerá otra vez en las tareas del responsable.
      </Dialog>
      {/* Diálogos del operativo */}
      <Dialog visible={confirm === "finish-no-photo"} title="¿Terminar sin foto del después?" onClose={() => setConfirm(null)}
        secondary={{ label: "Terminar sin foto", onPress: () => setStatus("DONE", "Tarea terminada"), testID: "task-finish-without-photo" }}
        primary={{ label: "Agregar foto del después", onPress: () => { setConfirm(null); addRefs.current.after?.(); }, testID: "task-finish-add-photo" }}>
        La administración usa la foto del después para demostrar el trabajo.
      </Dialog>
      <Dialog visible={confirm === "finish"} title="¿Terminar la tarea?" onClose={() => setConfirm(null)}
        secondary={{ label: "Volver", onPress: () => setConfirm(null) }}
        primary={{ label: "Terminar tarea", loading: busy, onPress: () => setStatus("DONE", "Tarea terminada"), testID: "task-confirm-finish" }}>
        Se avisará a la administración que está lista.
      </Dialog>

      {mode === "admin" ? (
        <TaskFormDialog visible={editing} mode="edit" initial={t} staff={staff} onClose={() => setEditing(false)}
          onSubmit={async (v) => {
            const updated = await updateTask(taskId, v);
            const merged = { ...t, ...(updated ?? {}), title: v.title, description: v.description, assigneeId: v.assigneeId || t.assigneeId, dueDate: v.dueDate || t.dueDate };
            setTask({ state: "ok", data: merged });
            onChanged?.(merged);
            setEditing(false);
            toast.show("Cambios guardados", "success");
          }} />
      ) : null}
    </View>
  );
}
