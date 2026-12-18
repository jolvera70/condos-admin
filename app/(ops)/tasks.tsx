// app/(ops)/tasks.tsx — S7-03 (§D7.7): "Mis tareas" del operativo (también la usan administrador y supervisor para
// lo que tienen asignado). Móvil primero: pestañas Por hacer / Terminadas, secciones por vencimiento y detalle con
// evidencia antes/después, Iniciar/Terminar y comentarios. Se quitó el kanban, la TopBar propia, las vistas de
// video/Office/WebView, la carga N+1 de adjuntos y comentarios y el `authorId: "me"`. La subida de archivos se movió
// tal cual a components/tasks/api.ts.
import { listMyTasks, listPeople, type StaffUser, type TaskDto } from "@/components/tasks/api";
import { mySections, myRecentDone } from "@/components/tasks/logic";
import { TaskDetail } from "@/components/tasks/TaskDetail";
import { TaskCard } from "@/components/tasks/TaskBits";
import { apiAuth } from "@/lib/api";
import { useApp } from "@/lib/store";
import { Banner, color, EmptyState, ErrorState, layout, LoadingState, PageHeader, Screen, space, Tabs, type } from "@/theme";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Text, View } from "react-native";

type Tab = "todo" | "done";

export default function MyTasksScreen() {
  const params = useLocalSearchParams<{ taskId?: string }>();
  const taskId = params.taskId ? String(params.taskId) : "";
  const router = useRouter();
  const { me } = useApp();
  const orgId = String(me?.orgs?.[0]?.orgId ?? "");

  const [tasks, setTasks] = useState<TaskDto[]>([]);
  const [state, setState] = useState<"loading" | "error" | "ok">("loading");
  const [boards, setBoards] = useState<Map<string, string>>(new Map());
  const [staff, setStaff] = useState<StaffUser[]>([]);
  const [tab, setTab] = useState<Tab>("todo");

  const load = useCallback(async () => {
    if (!orgId) return;
    setState("loading");
    try {
      setTasks(await listMyTasks(orgId));
      setState("ok");
    } catch (e) {
      console.error("No se pudieron cargar mis tareas", e);
      setState("error");
    }
  }, [orgId]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (!orgId) return;
    // El TaskResponse no trae boardName: se resuelve con la lista de condominios (respaldo "Condominio").
    apiAuth(`/board/boards?orgId=${encodeURIComponent(orgId)}&size=500`, "GET")
      .then((raw: any) => {
        const list = Array.isArray(raw) ? raw : raw?.content ?? [];
        setBoards(new Map(list.map((b: any) => [String(b.id), String(b.name ?? "")] as const)));
      })
      .catch((e) => console.error("No se pudieron cargar los condominios", e));
    listPeople(orgId).then(setStaff).catch((e) => { console.error("No se pudo cargar el personal", e); setStaff([]); });
  }, [orgId]);

  const nameById = useMemo(() => new Map(staff.map((u) => [u.id, u.name] as const)), [staff]);
  const userName = useCallback((id?: string | null) => {
    if (!id) return "la administración";
    if (id === me?.id) return (me as any)?.name || nameById.get(id) || "Tú";
    return nameById.get(id) ?? "Usuario sin nombre";
  }, [nameById, me]);

  const now = new Date();
  const sections = useMemo(() => mySections(tasks, now), [tasks]); // eslint-disable-line react-hooks/exhaustive-deps
  const done = useMemo(() => myRecentDone(tasks, now), [tasks]); // eslint-disable-line react-hooks/exhaustive-deps
  const todoCount = sections.reduce((n, s) => n + s.tasks.length, 0);
  const overdue = sections.find((s) => s.key === "overdue")?.tasks.length ?? 0;

  const open = (id: string) => router.setParams({ taskId: id } as any);
  const close = () => router.setParams({ taskId: undefined } as any);

  if (taskId) {
    const t = tasks.find((x) => x.id === taskId);
    return (
      <TaskDetail key={taskId} taskId={taskId} mode="operativo" orgId={orgId} boardName={t ? boards.get(t.boardId) || "Condominio" : undefined}
        userName={userName} breadcrumb={[{ label: "Mis tareas", onPress: close }, { label: t?.title ?? "Tarea" }]}
        onChanged={(u) => setTasks((xs) => xs.map((x) => (x.id === u.id ? { ...x, ...u } : x)))} />
    );
  }

  const card = (t: TaskDto) => (
    <TaskCard key={t.id} testID={`my-task-card-${t.id}`} task={t} showBoard boardName={boards.get(t.boardId) || "Condominio"}
      assigneeName={userName(t.assigneeId)} onPress={() => open(t.id)} />
  );

  return (
    <Screen testID="my-tasks" maxWidth={layout.readingMaxWidth}>
      <PageHeader title="Mis tareas" subtitle="Lo que tienes asignado en tus condominios" />
      <View testID="my-tasks-tabs" style={{ marginBottom: space[4] }}>
        <Tabs value={tab} onChange={setTab} items={[
          { value: "todo", label: "Por hacer", count: state === "ok" ? todoCount : undefined, testID: "my-tasks-tab-todo" },
          { value: "done", label: "Terminadas", testID: "my-tasks-tab-done" },
        ]} />
      </View>

      {state === "loading" ? <LoadingState rows={4} />
        : state === "error" ? <ErrorState testID="my-tasks-error" message="No pudimos cargar tus tareas." onRetry={load} />
          : tab === "todo" ? (
            todoCount === 0 ? (
              <EmptyState testID="my-tasks-empty" icon="checkmark-done-outline" title="No tienes tareas pendientes"
                description="Cuando la administración te asigne una tarea aparecerá aquí." />
            ) : (
              <View style={{ gap: space[5] }}>
                {overdue > 0 ? (
                  <Banner testID="my-tasks-overdue" tone="warning"
                    message={`Tienes ${overdue} ${overdue === 1 ? "tarea vencida" : "tareas vencidas"}.`} />
                ) : null}
                {sections.map((s) => (
                  <View key={s.key} testID={`my-tasks-section-${s.key}`} style={{ gap: space[3] }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: space[1] }}>
                      {s.key === "overdue" ? <Ionicons name="alert-circle" size={16} color={color.feedback.error.fg} /> : null}
                      <Text accessibilityRole="header" style={[type.caption, { color: s.key === "overdue" ? color.feedback.error.fg : color.text.muted }]}>
                        {s.title} ({s.tasks.length})
                      </Text>
                    </View>
                    {s.tasks.map(card)}
                  </View>
                ))}
              </View>
            )
          ) : done.length === 0 ? (
            <EmptyState icon="checkmark-done-outline" title="Aún no terminas tareas en los últimos 30 días." />
          ) : (
            <View style={{ gap: space[3] }}>{done.map(card)}</View>
          )}
    </Screen>
  );
}
