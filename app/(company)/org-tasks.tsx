// app/(company)/org-tasks.tsx — TAREAS-ORG: todas las tareas de los condominios de la empresa para el ADMINISTRADOR
// y el SUPERVISOR (el servidor limita al supervisor a sus condominios, S7-01). Filtros por condominio, responsable,
// estado y búsqueda; vista en lista o agrupada por condominio. Pulsar una tarea abre el detalle existente del
// condominio (/(company)/board-tasks?boardId&taskId). Ruta "org-tasks" (no "tasks"): /tasks ya es "Mis tareas" de (ops).
import { listOrgTasks, type TaskDto } from "@/components/tasks/api";
import type { AdminTab } from "@/components/tasks/logic";
import { AssigneeText, DueBadge, TaskCard } from "@/components/tasks/TaskBits";
import { useTaskPeople } from "@/components/tasks/usePeople";
import { apiAuth } from "@/lib/api";
import { useApp } from "@/lib/store";
import { OrgGateScreen, useActiveOrg } from "@/components/admin/useActiveOrg";
import { Ionicons } from "@expo/vector-icons";
import {
  Badge, Button, Card, color, DataTable, EmptyState, ErrorState, KpiCard, layout, LoadingState, PageHeader, radius, Screen, Select,
  space, Tabs, TaskStatusBadge, TextField, type,
} from "@/theme";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Text, useWindowDimensions, View } from "react-native";

type BoardLite = { id: string; name: string };
type View_ = "list" | "byBoard";
type Kpis = { open: number; inProgress: number; overdue: number; unassigned: number };

const PAGE = 50;
const UNASSIGNED = "__none__";

/** Consulta del servidor para cada pestaña (mismas pestañas y orden que el tablero del condominio, §D7.4). */
function tabQuery(tab: AdminTab): { status?: string[]; overdue?: boolean; sortBy: string; dir: "ASC" | "DESC" } {
  switch (tab) {
    case "active": return { status: ["OPEN", "IN_PROGRESS"], sortBy: "dueDate", dir: "ASC" };
    case "overdue": return { overdue: true, sortBy: "dueDate", dir: "ASC" };
    case "done": return { status: ["DONE"], sortBy: "completedAt", dir: "DESC" };
    case "canceled": return { status: ["CANCELED"], sortBy: "updatedAt", dir: "DESC" };
    default: return { sortBy: "createdAt", dir: "DESC" };
  }
}

const plural = (n: number) => `${n} ${n === 1 ? "tarea" : "tareas"}`;

export default function OrgTasksScreen() {
  const { me } = useApp();
  const active = useActiveOrg();
  const orgId = active.orgId;
  const router = useRouter();
  const { width } = useWindowDimensions();
  const mobile = width < layout.breakpointMobile;
  const { staff, assigneeName } = useTaskPeople(orgId);

  const [boards, setBoards] = useState<BoardLite[]>([]);
  const [boardId, setBoardId] = useState("");
  const [assignee, setAssignee] = useState("");
  const [tab, setTab] = useState<AdminTab>("active");
  const [qInput, setQInput] = useState("");
  const [q, setQ] = useState("");
  const [view, setView] = useState<View_>("list");

  const [rows, setRows] = useState<TaskDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [state, setState] = useState<"loading" | "error" | "ok">("loading");
  const [loadingMore, setLoadingMore] = useState(false);
  const [kpis, setKpis] = useState<Kpis | null>(null);

  // Condominios visibles (el servidor ya limita al supervisor a los suyos).
  useEffect(() => {
    if (!orgId) return;
    apiAuth(`/board/boards?orgId=${encodeURIComponent(orgId)}&page=0&size=200`, "GET")
      .then((raw: any) => {
        const xs: any[] = Array.isArray(raw) ? raw : raw?.content ?? [];
        setBoards(xs.map((b) => ({ id: String(b.id), name: String(b.name || "Condominio") }))
          .sort((a, b) => a.name.localeCompare(b.name, "es")));
      })
      .catch((e) => { console.error("No se pudieron cargar los condominios", e); setBoards([]); });
  }, [orgId]);

  useEffect(() => {
    const t = setTimeout(() => setQ(qInput), 300);
    return () => clearTimeout(t);
  }, [qInput]);

  const who = useMemo(() => (assignee === UNASSIGNED ? { unassigned: true } : assignee ? { assigneeId: assignee } : {}), [assignee]);

  const fetchPage = useCallback((p: number) => listOrgTasks(orgId, {
    boardId: boardId || undefined, ...who, ...tabQuery(tab), q, page: p, size: PAGE,
  }), [orgId, boardId, who, tab, q]);

  const load = useCallback(async () => {
    if (!orgId) return;
    setState("loading");
    try {
      const r = await fetchPage(0);
      setRows(r.content); setTotal(r.totalElements); setPage(0); setHasMore(!r.last);
      setState("ok");
    } catch (e) {
      console.error("No se pudieron cargar las tareas", e);
      setState("error");
    }
  }, [orgId, fetchPage]);

  useEffect(() => { load(); }, [load]);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const r = await fetchPage(page + 1);
      setRows((xs) => [...xs, ...r.content]); setPage(page + 1); setHasMore(!r.last);
    } catch (e) {
      console.error("No se pudieron cargar más tareas", e);
    } finally {
      setLoadingMore(false);
    }
  };

  // KPIs: conteos del servidor (size=1, solo totalElements) con los filtros de condominio y responsable.
  useEffect(() => {
    if (!orgId) return;
    let alive = true;
    setKpis(null);
    const base = { boardId: boardId || undefined, ...who, size: 1 };
    const count = (f: Parameters<typeof listOrgTasks>[1]) => listOrgTasks(orgId, { ...base, ...f }).then((r) => r.totalElements);
    Promise.all([
      count({ status: ["OPEN"] }),
      count({ status: ["IN_PROGRESS"] }),
      count({ overdue: true }),
      assignee && assignee !== UNASSIGNED ? Promise.resolve(0) : count({ status: ["OPEN", "IN_PROGRESS"], unassigned: true, assigneeId: undefined }),
    ]).then(([open, inProgress, overdue, unassigned]) => { if (alive) setKpis({ open, inProgress, overdue, unassigned }); })
      .catch((e) => { console.error("No se pudieron cargar los indicadores", e); if (alive) setKpis({ open: 0, inProgress: 0, overdue: 0, unassigned: 0 }); });
    return () => { alive = false; };
  }, [orgId, boardId, who, assignee]);

  const boardName = useCallback((id: string) => boards.find((b) => b.id === id)?.name ?? "Condominio", [boards]);

  const openTask = (t: TaskDto) => router.push({
    pathname: "/(company)/board-tasks", params: { boardId: t.boardId, orgId, boardName: boardName(t.boardId), taskId: t.id },
  } as any);

  const filtered = !!(boardId || assignee || q);
  const clearFilters = () => { setBoardId(""); setAssignee(""); setQInput(""); setQ(""); setTab("all"); };

  const groups = useMemo(() => {
    if (view !== "byBoard") return [];
    const by = new Map<string, TaskDto[]>();
    for (const t of rows) by.set(t.boardId, [...(by.get(t.boardId) ?? []), t]);
    return [...by.entries()].map(([id, tasks]) => ({ id, name: boardName(id), tasks }))
      .sort((a, b) => a.name.localeCompare(b.name, "es"));
  }, [rows, view, boardName]);

  const table = (data: TaskDto[], showBoard: boolean, testID: string) => mobile ? (
    <View style={{ gap: space[3] }}>
      {data.map((t) => (
        <TaskCard key={t.id} testID={`org-task-card-${t.id}`} task={t} assigneeName={assigneeName(t.assigneeId) || null}
          boardName={boardName(t.boardId)} showBoard onPress={() => openTask(t)} />
      ))}
    </View>
  ) : (
    <DataTable<TaskDto> testID={testID} accessibilityLabel="Tareas de los condominios" rows={data} rowKey={(t) => t.id}
      onRowPress={openTask} rowLabel={(t) => `Abrir tarea ${t.title} de ${boardName(t.boardId)}`}
      mobileRow={(t) => ({ title: t.title, onPress: () => openTask(t) })}
      columns={[
        { key: "task", header: "Tarea", flex: 3, render: (t) => (
          <View style={{ gap: 2 }}>
            <Text numberOfLines={1} style={[type.bodyStrong, { color: color.text.primary }]}>{t.title}</Text>
            {t.description ? <Text numberOfLines={1} style={[type.caption, { color: color.text.muted }]}>{t.description}</Text> : null}
          </View>
        ) },
        ...(showBoard ? [{ key: "board", header: "Condominio", flex: 1.6, render: (t: TaskDto) => (
          <Text numberOfLines={1} style={[type.body, { color: color.text.secondary }]}>{boardName(t.boardId)}</Text>
        ) }] : []),
        { key: "assignee", header: "Responsable", flex: 1.6, render: (t) => (
          t.assigneeId ? <AssigneeText name={assigneeName(t.assigneeId)} /> : <Badge label="Sin asignar" tone="warning" size="sm" />
        ) },
        { key: "status", header: "Estado", flex: 1.1, render: (t) => <TaskStatusBadge status={t.status} size="sm" /> },
        { key: "due", header: "Vence", flex: 1.6, render: (t) => <DueBadge dueDate={t.dueDate} status={String(t.status)} /> },
      ]} />
  );

  const viewToggle = (
    <View testID="org-tasks-view" accessibilityRole={"radiogroup" as any} accessibilityLabel="Cómo ver las tareas"
      style={{ flexDirection: "row", gap: space[2] }}>
      <Button testID="org-tasks-view-list" icon="list-outline" label="Lista" variant={view === "list" ? "primary" : "secondary"}
        accessibilityLabel={`Ver en lista${view === "list" ? " (seleccionado)" : ""}`} onPress={() => setView("list")} />
      <Button testID="org-tasks-view-board" icon="business-outline" label="Por condominio" variant={view === "byBoard" ? "primary" : "secondary"}
        accessibilityLabel={`Agrupar por condominio${view === "byBoard" ? " (seleccionado)" : ""}`} onPress={() => setView("byBoard")} />
    </View>
  );

  if (active.gate) return <OrgGateScreen testID="org-tasks" title="Tareas" active={active} />;
  return (
    <Screen testID="org-tasks" maxWidth={layout.contentMaxWidth}>
      <PageHeader title="Tareas" breadcrumb={active.crumbs} subtitle="Todas las tareas de tus condominios" />

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[4], marginBottom: space[6] }}>
        {[
          { id: "org-kpi-open", label: "Abiertas", value: kpis?.open, tone: "info" as const, icon: "time-outline" as const, onPress: () => setTab("active") },
          { id: "org-kpi-in-progress", label: "En curso", value: kpis?.inProgress, tone: "warning" as const, icon: "play-circle-outline" as const, onPress: () => setTab("active") },
          { id: "org-kpi-overdue", label: "Vencidas", value: kpis?.overdue, tone: "error" as const, icon: "alert-circle" as const, onPress: () => setTab("overdue"),
            caption: kpis ? (kpis.overdue > 0 ? "Requieren atención" : "Todo a tiempo") : undefined },
          { id: "org-kpi-unassigned", label: "Sin asignar", value: kpis?.unassigned, tone: "neutral" as const, icon: "person-add-outline" as const,
            onPress: () => { setAssignee(UNASSIGNED); setTab("active"); }, caption: "Activas sin responsable" },
        ].map((k) => (
          <KpiCard key={k.id} testID={k.id} label={k.label} value={String(k.value ?? 0)} tone={k.tone} icon={k.icon} caption={k.caption}
            loading={!kpis} onPress={k.onPress} style={mobile ? { flexBasis: "45%", minWidth: 0 } : undefined} />
        ))}
      </View>

      <Card padding="none">
        <View style={{ padding: space[4], gap: space[3] }}>
          <View style={{ flexDirection: mobile ? "column" : "row", gap: space[3], alignItems: mobile ? "stretch" : "flex-end", flexWrap: "wrap" }}>
            <View style={{ flexBasis: mobile ? undefined : 240, flexGrow: 1 }}>
              <Select testID="org-tasks-board" label="Condominio" value={boardId} onChange={setBoardId}
                options={[{ value: "", label: "Todos" }, ...boards.map((b) => ({ value: b.id, label: b.name }))]} />
            </View>
            <View style={{ flexBasis: mobile ? undefined : 240, flexGrow: 1 }}>
              <Select testID="org-tasks-assignee" label="Responsable" value={assignee} onChange={setAssignee}
                options={[{ value: "", label: "Todos" }, { value: UNASSIGNED, label: "Sin asignar" }, ...staff.map((u) => ({ value: u.id, label: u.name }))]} />
            </View>
            <View style={{ flexBasis: mobile ? undefined : 260, flexGrow: 2 }}>
              <TextField testID="org-tasks-search" label="Buscar" placeholder="Buscar por título o descripción" value={qInput} onChangeText={setQInput} />
            </View>
          </View>
          <View style={{ flexDirection: mobile ? "column" : "row", gap: space[3], alignItems: mobile ? "stretch" : "center", justifyContent: "space-between" }}>
            <View testID="org-tasks-tabs" style={{ flexShrink: 1 }}>
              <Tabs value={tab} onChange={setTab} items={[
                { value: "active", label: "Activas", count: kpis ? kpis.open + kpis.inProgress : undefined, testID: "org-tab-active" },
                { value: "overdue", label: "Vencidas", count: kpis?.overdue, testID: "org-tab-overdue" },
                { value: "done", label: "Terminadas", count: tab === "done" && state === "ok" ? total : undefined, testID: "org-tab-done" },
                { value: "canceled", label: "Canceladas", count: tab === "canceled" && state === "ok" ? total : undefined, testID: "org-tab-canceled" },
                { value: "all", label: "Todas", count: tab === "all" && state === "ok" ? total : undefined, testID: "org-tab-all" },
              ]} />
            </View>
            {viewToggle}
          </View>
        </View>

        <View style={{ padding: mobile || view === "byBoard" ? space[3] : 0, paddingTop: 0 }}>
          {state === "loading" ? <View style={{ padding: space[4] }}><LoadingState variant="list" rows={5} /></View>
            : state === "error" ? (
              <View style={{ padding: space[4] }}>
                <ErrorState testID="org-tasks-error" message="No pudimos cargar las tareas." onRetry={load} />
              </View>
            ) : rows.length === 0 ? (
              <View style={{ padding: space[4] }}>
                {!filtered && tab === "all" ? (
                  <EmptyState testID="org-tasks-empty" icon="clipboard-outline" title="Aún no hay tareas en tus condominios"
                    description="Las tareas se crean desde cada condominio. Aquí verás quién las tiene y cómo van."
                    action={{ label: "Ver condominios", onPress: () => router.push("/(company)/boards" as any) }} />
                ) : (
                  <EmptyState testID="org-tasks-empty" compact title="No hay tareas que coincidan."
                    action={{ label: "Quitar filtros", onPress: clearFilters }} />
                )}
              </View>
            ) : view === "byBoard" ? (
              <View style={{ gap: space[5], paddingTop: space[2] }}>
                {groups.map((g) => (
                  <View key={g.id} testID={`org-tasks-group-${g.id}`} style={{ gap: space[2] }}>
                    <View accessibilityRole="header" style={{ flexDirection: "row", alignItems: "center", gap: space[2], paddingHorizontal: space[1] }}>
                      <Ionicons name="business-outline" size={18} color={color.text.muted} accessibilityElementsHidden importantForAccessibility="no" />
                      <Text style={[type.h3, { color: color.text.primary }]}>{g.name}</Text>
                      <Badge testID={`org-tasks-group-count-${g.id}`} label={plural(g.tasks.length)} tone="neutral" size="sm" />
                    </View>
                    <View style={mobile ? undefined : { borderWidth: 1, borderColor: color.border.subtle, borderRadius: radius.lg, overflow: "hidden" }}>
                      {table(g.tasks, false, `org-tasks-table-${g.id}`)}
                    </View>
                  </View>
                ))}
              </View>
            ) : table(rows, true, "org-tasks-table")}
        </View>

        {state === "ok" && rows.length > 0 ? (
          <View style={{ padding: space[4], flexDirection: mobile ? "column" : "row", alignItems: mobile ? "stretch" : "center", justifyContent: "space-between", gap: space[3] }}>
            <Text testID="org-tasks-count" style={[type.caption, { color: color.text.muted }]}>
              {`Mostrando ${rows.length} de ${plural(total)}`}
            </Text>
            {hasMore ? (
              <Button testID="org-tasks-more" variant="secondary" label="Cargar más" loading={loadingMore} loadingLabel="Cargando…"
                onPress={loadMore} fullWidth={mobile} />
            ) : null}
          </View>
        ) : null}
      </Card>
    </Screen>
  );
}
