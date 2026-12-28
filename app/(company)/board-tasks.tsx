// app/(company)/board-tasks.tsx — S7-02 (§D7.4): tareas de un condominio para el administrador/supervisor.
// Registro del trabajo hecho en el condominio: KPIs de avance, pestañas, búsqueda, crear/editar y detalle con
// evidencia antes/después. El detalle vive en la misma ruta con `taskId` (router.setParams) para que el botón
// atrás y la miga regresen a la lista. Todo de @/theme.
import { createTask, listBoardTasks, onlyStaff, type TaskDto } from "@/components/tasks/api";
import { filterTab, matchesQuery, sortForTab, taskKpis, type AdminTab } from "@/components/tasks/logic";
import { TaskDetail } from "@/components/tasks/TaskDetail";
import { AssigneeText, DueBadge, TaskCard } from "@/components/tasks/TaskBits";
import { TaskFormDialog } from "@/components/tasks/TaskFormDialog";
import { useTaskPeople } from "@/components/tasks/usePeople";
import { apiAuth } from "@/lib/api";
import { useApp } from "@/lib/store";
import {
  Badge, Button, Card, color, DataTable, EmptyState, ErrorState, KpiCard, layout, LoadingState, monthName, PageHeader,
  Screen, space, Tabs, TaskStatusBadge, TextField, type, useToast,
} from "@/theme";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Text, useWindowDimensions, View } from "react-native";
import { BoardForbiddenContent } from "../../components/boards/useBoardScope";
import { OrgGateScreen, useActiveOrg } from "../../components/admin/useActiveOrg";

export default function BoardTasksScreen() {
  const params = useLocalSearchParams<{ boardId?: string; orgId?: string; boardName?: string; taskId?: string }>();
  const boardId = String(params.boardId ?? "");
  const taskId = params.taskId ? String(params.taskId) : "";
  const { me } = useApp();
  // orgId: el de la sesión (el servidor valida la pertenencia del board con el JWT).
  // UI-SUPERADMIN: la empresa activa (para el superadmin, la de ?orgId= o la elegida).
  const active = useActiveOrg();
  const orgId = active.orgId;
  const saCrumbs = active.crumbs ?? [];
  const gated = !!active.gate; // SA-REV-05: sin empresa (o resolviéndola) no se pide nada
  const router = useRouter();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const mobile = width < layout.breakpointMobile;

  const [boardName, setBoardName] = useState(params.boardName ? String(params.boardName) : "");
  const [tasks, setTasks] = useState<TaskDto[]>([]);
  const [state, setState] = useState<"loading" | "error" | "forbidden" | "ok">("loading");
  const { people: staff, userName, assigneeName } = useTaskPeople(orgId);
  const [tab, setTab] = useState<AdminTab>("active");
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    if (!boardId || gated) return;
    setState("loading");
    try {
      setTasks(await listBoardTasks(boardId));
      setState("ok");
    } catch (e: any) {
      console.error("No se pudieron cargar las tareas", e);
      setState(e?.status === 403 ? "forbidden" : "error"); // S10-04 (ARQ-51)
    }
  }, [boardId, gated]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (boardName || !boardId || gated) return;
    apiAuth(`/board/boards/${encodeURIComponent(boardId)}`, "GET")
      .then((b: any) => setBoardName(String(b?.name ?? "")))
      .catch((e) => console.error("No se pudo cargar el condominio", e));
  }, [boardId, boardName, gated]);

  const now = new Date();
  const kpis = useMemo(() => taskKpis(tasks, now), [tasks]); // eslint-disable-line react-hooks/exhaustive-deps
  const counts = useMemo(() => ({
    active: filterTab(tasks, "active", now).length, overdue: filterTab(tasks, "overdue", now).length,
    done: filterTab(tasks, "done", now).length, canceled: filterTab(tasks, "canceled", now).length, all: filterTab(tasks, "all", now).length,
  }), [tasks]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = useMemo(() => sortForTab(filterTab(tasks, tab, now).filter((t) => matchesQuery(t, q, assigneeName)), tab, now),
    [tasks, tab, q, staff]); // eslint-disable-line react-hooks/exhaustive-deps

  const goBoards = () => router.push("/(company)/boards" as any);
  const openTask = (id: string) => router.setParams({ taskId: id } as any);
  const closeTask = () => router.setParams({ taskId: undefined } as any);
  const shownName = boardName || "Condominio";

  if (active.gate) return <OrgGateScreen testID="board-tasks" title="Tareas" active={active} />;

  if (taskId) {
    return (
      <TaskDetail key={taskId} taskId={taskId} mode="admin" orgId={orgId} boardName={shownName} staff={onlyStaff(staff)} userName={userName}
        breadcrumb={[...saCrumbs, { label: "Condominios", onPress: goBoards }, { label: shownName, onPress: closeTask }, { label: "Tareas", onPress: closeTask }]}
        onChanged={(t) => setTasks((xs) => xs.map((x) => (x.id === t.id ? { ...x, ...t } : x)))} />
    );
  }

  // S8-03 (§D8.2) / S11-06: el reporte de trabajo para el comité vive en su propia pantalla, por condominio y periodo.
  const openReport = () => router.push({ pathname: "/(company)/board-report", params: { boardId, orgId, boardName: shownName } } as any);
  const newButton = (
    <View style={{ flexDirection: mobile ? "column" : "row", gap: space[2] }}>
      <Button testID="task-new" icon="add" label="Nueva tarea" onPress={() => setCreating(true)} fullWidth={mobile} />
      <Button testID="task-report" variant="secondary" icon="document-text-outline" label="Reporte de trabajo"
        onPress={openReport} fullWidth={mobile} />
    </View>
  );
  const month = monthName(now);

  return (
    <Screen testID="board-tasks" maxWidth={layout.contentMaxWidth}>
      <PageHeader breadcrumb={[...saCrumbs, { label: "Condominios", onPress: goBoards }, { label: shownName }]} title="Tareas"
        subtitle={`${shownName} · Registro del trabajo en el condominio`} actions={mobile ? undefined : newButton} />
      {mobile ? <View style={{ marginTop: -space[3], marginBottom: space[5] }}>{newButton}</View> : null}

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[4], marginBottom: space[6] }}>
        {[
          { id: "kpi-open", label: "Pendientes", value: kpis.open, tone: "info" as const, icon: "time-outline" as const, tab: "active" as AdminTab },
          { id: "kpi-in-progress", label: "En curso", value: kpis.inProgress, tone: "warning" as const, icon: "play-circle-outline" as const, tab: "active" as AdminTab },
          { id: "kpi-overdue", label: "Vencidas", value: kpis.overdue, tone: "error" as const, icon: "alert-circle" as const, tab: "overdue" as AdminTab,
            caption: kpis.overdue > 0 ? "Requieren atención" : "Todo a tiempo" },
          { id: "kpi-done-month", label: `Terminadas en ${month}`, value: kpis.doneThisMonth, tone: "success" as const, icon: "checkmark-circle" as const, tab: "done" as AdminTab,
            caption: `${kpis.doneTotal} en total` },
        ].map((k) => (
          <KpiCard key={k.id} testID={k.id} label={k.label} value={String(k.value)} tone={k.tone} icon={k.icon} caption={k.caption}
            loading={state === "loading"} onPress={() => setTab(k.tab)}
            style={mobile ? { flexBasis: "45%", minWidth: 0 } : undefined} />
        ))}
      </View>

      <Card padding="none">
        <View style={{ padding: space[4], gap: space[3] }}>
          <View style={{ maxWidth: mobile ? undefined : 420 }}>
            <TextField testID="task-search" label="Buscar" placeholder="Buscar por título o responsable" value={q} onChangeText={setQ} />
          </View>
          <View testID="task-tabs">
            <Tabs value={tab} onChange={setTab} items={[
              { value: "active", label: "Activas", count: counts.active, testID: "task-tab-active" },
              { value: "overdue", label: "Vencidas", count: counts.overdue, testID: "task-tab-overdue" },
              { value: "done", label: "Terminadas", count: counts.done, testID: "task-tab-done" },
              { value: "canceled", label: "Canceladas", count: counts.canceled, testID: "task-tab-canceled" },
              { value: "all", label: "Todas", count: counts.all, testID: "task-tab-all" },
            ]} />
          </View>
        </View>

        {state === "loading" ? <View style={{ padding: space[4] }}><LoadingState variant="list" rows={5} /></View>
          : state === "forbidden" ? (
            <View style={{ padding: space[4] }}><BoardForbiddenContent /></View>
          ) : state === "error" ? (
            <View style={{ padding: space[4] }}>
              <ErrorState testID="task-list-error" message="No pudimos cargar las tareas." onRetry={load} />
            </View>
          ) : tasks.filter((t) => t.status !== "ARCHIVED").length === 0 ? (
            <View style={{ padding: space[4] }}>
              <EmptyState testID="task-empty" icon="clipboard-outline" title="Aún no hay tareas en este condominio"
                description="Registra el trabajo que se hace aquí: mantenimiento, reparaciones y pendientes, con fotos de evidencia."
                action={{ label: "Nueva tarea", onPress: () => setCreating(true) }} />
            </View>
          ) : rows.length === 0 ? (
            <View style={{ padding: space[4] }}>
              <EmptyState compact title="No hay tareas que coincidan." action={{ label: "Ver todas", onPress: () => { setTab("all"); setQ(""); } }} />
            </View>
          ) : mobile ? (
            <View style={{ padding: space[3], gap: space[3] }}>
              {rows.map((t) => (
                <TaskCard key={t.id} testID={`task-card-${t.id}`} task={t} assigneeName={assigneeName(t.assigneeId) || null} onPress={() => openTask(t.id)} />
              ))}
            </View>
          ) : (
            <DataTable<TaskDto> testID="task-table" accessibilityLabel="Tareas del condominio" rows={rows} rowKey={(t) => t.id}
              onRowPress={(t) => openTask(t.id)} rowLabel={(t) => `Abrir tarea ${t.title}`}
              mobileRow={(t) => ({ title: t.title, onPress: () => openTask(t.id) })}
              columns={[
                { key: "task", header: "Tarea", flex: 3, render: (t) => (
                  <View style={{ gap: 2 }}>
                    <Text numberOfLines={1} style={[type.bodyStrong, { color: color.text.primary }]}>{t.title}</Text>
                    {t.description ? <Text numberOfLines={1} style={[type.caption, { color: color.text.muted }]}>{t.description}</Text> : null}
                  </View>
                ) },
                { key: "assignee", header: "Responsable", flex: 1.5, render: (t) => (
                  t.assigneeId ? <AssigneeText name={assigneeName(t.assigneeId)} /> : <Badge label="Sin asignar" tone="warning" size="sm" />
                ) },
                { key: "due", header: "Fecha límite", flex: 1.5, render: (t) => <DueBadge dueDate={t.dueDate} status={String(t.status)} /> },
                { key: "status", header: "Estado", flex: 1, render: (t) => <TaskStatusBadge status={t.status} size="sm" /> },
              ]} />
          )}
      </Card>

      <TaskFormDialog visible={creating} mode="create" staff={onlyStaff(staff)} onClose={() => setCreating(false)}
        onSubmit={async (v) => {
          await createTask(boardId, {
            title: v.title, description: v.description || undefined,
            assigneeId: v.assigneeId || undefined, dueDate: v.dueDate || undefined,
          });
          setCreating(false);
          setTab("active");
          toast.show("Tarea creada", "success");
          await load();
        }} />
    </Screen>
  );
}
