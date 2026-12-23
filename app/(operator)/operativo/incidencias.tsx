// app/(operator)/operativo/incidencias.tsx — UI-PERSONAL OP-2 (ui-op-cond.md): levantar reportes y repartir lo que nadie atiende.
// S11-07 (ARQ-60b): URL propia `/operativo/incidencias`; `/incidencias` es la del condómino (y redirige aquí al operativo).
// Ejecutar las tareas es trabajo de "Mis tareas" ((ops)/tasks). Pestañas "Sin asignar" (del condominio elegido) y
// "Reportadas por mí" (toda la org), cada una con su fuente y su error (D-6, antes `catch {}` silenciosos). Estados de
// tarea de §D7.2 con TaskStatusBadge; nombres de personas, nunca ids.
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { Text, useWindowDimensions, View } from "react-native";
import {
  Badge, Banner, Button, Card, DataTable, Dialog, EmptyState, ErrorState, FilterBar, LoadingState, PageHeader, Select, Tabs,
  TaskStatusBadge, TextField, color, formatDate, layout, space, timeAgo, type, useToast,
} from "@/theme";
import { ScopedScreen } from "../../../components/boards/ScopedScreen";
import type { BoardScope } from "../../../components/boards/useBoardScope";
import { createTask, listBoardTasks, updateTask, type TaskDto } from "../../../components/tasks/api";
import { TaskCard } from "../../../components/tasks/TaskBits";
import { useTaskPeople } from "../../../components/tasks/usePeople";
import { apiAuth } from "../../../lib/api";
import { normalize } from "../../../lib/boards";
import { useApp } from "../../../lib/store";
import { useSource } from "../../../lib/useSource";

type Tab = "unassigned" | "mine";
const OPEN = new Set(["OPEN", "IN_PROGRESS"]);

export default function OperatorIncidents() {
  return (
    <ScopedScreen role="operativo" testID="op-incidents" title="Incidencias">
      {(s) => <Incidents key={s.boardId} scope={s} />}
    </ScopedScreen>
  );
}

function Incidents({ scope }: { scope: BoardScope }) {
  const { orgId, boardId, boardName } = scope;
  const { me } = useApp();
  const myId = String(me?.id ?? "");
  const toast = useToast();
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const tab: Tab = params.tab === "mine" ? "mine" : "unassigned";
  const { people, staff } = useTaskPeople(orgId);
  const { width } = useWindowDimensions();
  const mobile = width < layout.breakpointMobile;
  const personName = (id?: string | null) => (!id ? "—" : id === myId ? "Tú" : people.find((p) => p.id === id)?.name ?? "Usuario sin nombre");
  const boardNameOf = (id?: string | null) => scope.ob?.boards.find((b) => b.id === id)?.name ?? "Condominio";

  const unassignedSrc = useSource<TaskDto[]>(boardId ? `board-tasks:${boardId}` : null, () => listBoardTasks(boardId), "board tasks");
  const mineSrc = useSource<TaskDto[]>(orgId ? `mine:${orgId}` : null, async () => {
    const raw: any = await apiAuth(`/board/tasks?orgId=${encodeURIComponent(orgId)}&reportedBy=me&size=50&sortBy=createdAt&dir=DESC`, "GET");
    return Array.isArray(raw) ? raw : raw?.content ?? [];
  }, "tasks reported by me");

  const [assignedLocal, setAssignedLocal] = useState<Set<string>>(new Set());
  useEffect(() => setAssignedLocal(new Set()), [unassignedSrc.data]);
  const unassigned = useMemo(() => (unassignedSrc.data ?? [])
    .filter((t) => !t.assigneeId && OPEN.has(String(t.status)) && !assignedLocal.has(t.id))
    .sort((a, b) => Date.parse(a.createdAt ?? "") - Date.parse(b.createdAt ?? "")), [unassignedSrc.data, assignedLocal]);
  const mine = mineSrc.data ?? [];

  const [query, setQuery] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => { const t = setTimeout(() => setTerm(normalize(query)), 200); return () => clearTimeout(t); }, [query]);
  const match = (t: TaskDto) => !term || normalize(`${t.title} ${t.description ?? ""}`).includes(term);

  const [creating, setCreating] = useState(false);
  const [assigning, setAssigning] = useState<TaskDto | null>(null);

  const staffOptions = useMemo(() => [
    ...(myId ? [{ value: myId, label: "Yo" }] : []),
    ...staff.filter((p) => p.id !== myId).map((p) => ({ value: p.id, label: p.name })),
  ], [staff, myId]);

  const unassignedBody = () => {
    if (unassignedSrc.error && !unassignedSrc.data) return <ErrorState testID="op-incidents-error" message="No pudimos cargar las incidencias." onRetry={unassignedSrc.reload} />;
    if (!unassignedSrc.data) return <LoadingState rows={4} />;
    if (!unassigned.length) return <EmptyState testID="op-incidents-empty" icon="checkmark-done-outline" title={`Todo está asignado en ${boardName}`} />;
    const rows = unassigned.filter(match);
    if (!rows.length) return <EmptyState compact icon="search-outline" title={`Nada coincide con “${query.trim()}”.`} action={{ label: "Limpiar búsqueda", onPress: () => setQuery("") }} />;
    if (mobile) {
      return (
        <View testID="op-incidents-table" style={{ gap: space[3], padding: space[3] }}>
          {rows.map((t) => <TaskCard key={t.id} testID={`op-incident-card-${t.id}`} task={t} assigneeName="" onPress={() => setAssigning(t)} />)}
        </View>
      );
    }
    return (
      <DataTable testID="op-incidents-table" accessibilityLabel="Incidencias sin asignar" rows={rows} rowKey={(t) => t.id}
        columns={[
          { key: "title", header: "Incidencia", flex: 2.4, render: (t) => (
            <View style={{ minWidth: 0, gap: 2 }}>
              <Text numberOfLines={1} style={[type.bodyStrong, { color: color.text.primary }]}>{t.title}</Text>
              {t.description ? <Text numberOfLines={1} style={[type.caption, { color: color.text.muted }]}>{t.description}</Text> : null}
            </View>
          ) },
          { key: "by", header: "Reportada por", flex: 1.3, render: (t) => <Text numberOfLines={1} style={[type.body, { color: color.text.secondary }]}>{personName(t.reportedBy)}</Text> },
          { key: "ago", header: "Hace", flex: 1, render: (t) => <Text style={[type.body, { color: color.text.secondary }]}>{timeAgo(t.createdAt)}</Text> },
          { key: "status", header: "Estado", flex: 1, render: (t) => <TaskStatusBadge status={t.status} size="sm" /> },
          { key: "action", header: "Acción", flex: 1.1, align: "right", render: (t) => (
            <Button testID={`op-incident-assign-${t.id}`} label="Asignar" icon="person-add-outline" variant="secondary"
              accessibilityLabel={`Asignar ${t.title}`} onPress={() => setAssigning(t)} />
          ) },
        ]}
        mobileRow={(t) => ({ title: t.title, subtitle: `${personName(t.reportedBy)} · ${timeAgo(t.createdAt)}`, trailing: <TaskStatusBadge status={t.status} size="sm" />, onPress: () => setAssigning(t) })} />
    );
  };

  const mineBody = () => {
    if (mineSrc.error && !mineSrc.data) return <ErrorState testID="op-incidents-mine-error" message="No pudimos cargar las incidencias." onRetry={mineSrc.reload} />;
    if (!mineSrc.data) return <LoadingState rows={4} />;
    if (!mine.length) {
      return <EmptyState testID="op-incidents-mine-empty" icon="construct-outline" title="Aún no reportas incidencias"
        action={{ label: "Reportar incidencia", onPress: () => setCreating(true) }} />;
    }
    const rows = mine.filter(match);
    if (!rows.length) return <EmptyState compact icon="search-outline" title={`Nada coincide con “${query.trim()}”.`} action={{ label: "Limpiar búsqueda", onPress: () => setQuery("") }} />;
    const openMine = (t: TaskDto) => router.push({ pathname: "/(ops)/tasks", params: { taskId: t.id } } as any);
    return (
      <DataTable testID="op-incidents-mine-table" accessibilityLabel="Incidencias reportadas por mí" rows={rows} rowKey={(t) => t.id}
        columns={[
          { key: "title", header: "Incidencia", flex: 2.2, render: (t) => (
            <View style={{ minWidth: 0, gap: 2 }}>
              <Text numberOfLines={1} style={[type.bodyStrong, { color: color.text.primary }]}>{t.title}</Text>
              {t.assigneeId === myId ? (
                <Button testID={`op-incident-open-${t.id}`} label="Abrir en Mis tareas" variant="ghost" icon="open-outline" onPress={() => openMine(t)} />
              ) : null}
            </View>
          ) },
          { key: "board", header: "Condominio", flex: 1.3, render: (t) => <Text numberOfLines={1} style={[type.body, { color: color.text.secondary }]}>{boardNameOf(t.boardId)}</Text> },
          { key: "who", header: "Responsable", flex: 1.3, render: (t) => t.assigneeId
            ? <Text numberOfLines={1} style={[type.body, { color: color.text.secondary }]}>{personName(t.assigneeId)}</Text>
            : <Badge size="sm" tone="warning" icon="alert-circle-outline" label="Sin asignar" /> },
          { key: "status", header: "Estado", flex: 1, render: (t) => <TaskStatusBadge status={t.status} size="sm" /> },
          { key: "date", header: "Fecha", flex: 1, render: (t) => <Text style={[type.body, { color: color.text.secondary }]}>{formatDate(t.createdAt)}</Text> },
        ]}
        mobileRow={(t) => ({
          title: t.title,
          subtitle: `${boardNameOf(t.boardId)} · ${t.assigneeId ? personName(t.assigneeId) : "Sin asignar"} · ${formatDate(t.createdAt)}`,
          trailing: <TaskStatusBadge status={t.status} size="sm" />,
          onPress: t.assigneeId === myId ? () => openMine(t) : undefined,
        })} />
    );
  };

  return (
    <>
      <PageHeader title="Incidencias" subtitle="Reporta problemas y asigna lo que nadie está atendiendo."
        actions={<>{scope.actionsLeft}<Button testID="op-incident-create" label="Reportar incidencia" icon="add" onPress={() => setCreating(true)} /></>} />
      <View style={{ gap: space[4] }}>
        <Tabs<Tab> value={tab} onChange={(v) => router.setParams({ tab: v } as any)} items={[
          { value: "unassigned", label: "Sin asignar", count: unassignedSrc.data ? unassigned.length : undefined, testID: "op-incidents-tab-unassigned" },
          { value: "mine", label: "Reportadas por mí", count: mineSrc.data ? mine.length : undefined, testID: "op-incidents-tab-mine" },
        ]} />
        <FilterBar search={{ value: query, onChange: setQuery, label: "Buscar incidencia", placeholder: "Buscar por título o descripción", testID: "op-incidents-search" }} />
        <Card padding="none">{tab === "unassigned" ? unassignedBody() : mineBody()}</Card>
      </View>
      <ReportDialog visible={creating} boardId={boardId} boardName={boardName} options={staffOptions} onClose={() => setCreating(false)}
        onDone={() => { setCreating(false); toast.show("Incidencia reportada"); unassignedSrc.reload(); mineSrc.reload(); }} />
      <AssignDialog task={assigning} options={staffOptions} onClose={() => setAssigning(null)}
        onDone={(t, name) => { setAssigning(null); setAssignedLocal((s) => new Set(s).add(t.id)); toast.show(`Asignada a ${name}`); mineSrc.reload(); }} />
    </>
  );
}

const errorText = (e: any) => (e?.status === 403 ? "No tienes permiso para hacer este cambio."
  : e?.status === 400 ? "Revisa los datos de la incidencia: el servidor no los aceptó." : "No pudimos guardar. Inténtalo de nuevo.");

function ReportDialog({ visible, boardId, boardName, options, onClose, onDone }: {
  visible: boolean; boardId: string; boardName: string; options: { value: string; label: string }[]; onClose: () => void; onDone: () => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignee, setAssignee] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (visible) { setTitle(""); setDescription(""); setAssignee(""); setAttempted(false); setTouched(false); setSaving(false); setError(null); } }, [visible]);
  const t = title.trim();
  const problem = t.length < 3 ? "Escribe el título (al menos 3 caracteres)." : t.length > 120 ? "Usa 120 caracteres o menos." : null;
  const descProblem = description.length > 1000 ? "Usa 1000 caracteres o menos." : null;
  const submit = async () => {
    setAttempted(true);
    if (problem || descProblem || saving) return;
    setSaving(true); setError(null);
    try {
      await createTask(boardId, { title: t, description: description.trim() || undefined, assigneeId: assignee || undefined });
      onDone();
    } catch (e: any) {
      console.warn("[OperatorIncidents] falló reportar", e?.status ?? "");
      setError(errorText(e));
    } finally { setSaving(false); }
  };
  return (
    <Dialog visible={visible} testID="op-incident-form" title="Reportar incidencia" onClose={onClose}
      primary={{ label: "Reportar", onPress: submit, loading: saving, disabled: attempted && (!!problem || !!descProblem), testID: "op-incident-form-submit" }}
      secondary={{ label: "Cancelar", onPress: onClose }}>
      <View style={{ gap: space[4] }}>
        {error ? <Banner tone="error" message={error} /> : null}
        <Text style={[type.body, { color: color.text.secondary }]}>{`Condominio: ${boardName}`}</Text>
        <TextField label="Título" required testID="op-incident-form-title" value={title} onChangeText={setTitle} maxLength={120}
          onBlur={() => setTouched(true)} errorText={touched || attempted ? problem ?? undefined : undefined} placeholder="Ej. Fuga de agua en la cisterna" />
        <TextField label="Descripción (opcional)" kind="multiline" testID="op-incident-form-description" value={description} onChangeText={setDescription}
          maxLength={1000} errorText={descProblem ?? undefined} helperText={`${description.length}/1000`} />
        <Select label="Asignar a" testID="op-incident-form-assignee" value={assignee} onChange={setAssignee}
          options={[{ value: "", label: "Sin asignar" }, ...options]} />
      </View>
    </Dialog>
  );
}

function AssignDialog({ task, options, onClose, onDone }: {
  task: TaskDto | null; options: { value: string; label: string }[]; onClose: () => void; onDone: (t: TaskDto, name: string) => void;
}) {
  const [who, setWho] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (task) { setWho(options[0]?.value ?? ""); setSaving(false); setError(null); } }, [task]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = async () => {
    if (!task || !who || saving) return;
    setSaving(true); setError(null);
    try {
      // El servidor conserva dueDate cuando no se manda.
      await updateTask(task.id, { title: task.title, description: task.description ?? "", assigneeId: who });
      const label = options.find((o) => o.value === who)?.label ?? "la persona elegida";
      onDone(task, label === "Yo" ? "ti" : label);
    } catch (e: any) {
      console.warn("[OperatorIncidents] falló asignar", e?.status ?? "");
      setError(errorText(e));
    } finally { setSaving(false); }
  };
  return (
    <Dialog visible={!!task} testID="op-incident-assign-dialog" title={task ? `Asignar “${task.title}”` : ""} onClose={onClose}
      primary={{ label: "Asignar", onPress: submit, loading: saving, disabled: !who, testID: "op-incident-assign-confirm" }}
      secondary={{ label: "Cancelar", onPress: onClose }}>
      <View style={{ gap: space[4] }}>
        {error ? <Banner tone="error" message={error} /> : null}
        <Select label="Responsable" testID="op-incident-assign-who" value={who} onChange={setWho} options={options} placeholder="Elige a una persona" />
      </View>
    </Dialog>
  );
}
