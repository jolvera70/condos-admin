// app/(company)/board-report.tsx — S8-03 (§D8.2): reporte de trabajo de UN condominio en un periodo, para compartir
// con el comité. Pantalla propia (?boardId&orgId&boardName&from&to): se puede volver, recargar y abrir la misma vista.
// Datos de GET /board/boards/{id}/work-report (BE-8.5); el PDF (BE-8.6) se descarga con token → blob.
import { AuthImage, EvidenceViewer } from "@/components/tasks/Evidence";
import type { AttachmentDto, TaskDto } from "@/components/tasks/api";
import { AssigneeText, DueBadge, TaskCard } from "@/components/tasks/TaskBits";
import { apiAuth } from "@/lib/api";
import { downloadAuthed } from "@/lib/download";
import {
  avgDays, closeDaysText, CUSTOM, doneSentence, lastMonths, pdfErrorMessage, pendingOverdueCaption, periodError, periodLabel, reportFileName, todayIso,
  type WorkReportDto,
} from "@/lib/workReport";
import {
  Badge, Banner, Button, Card, color, DataTable, DateField, EmptyState, ErrorState, formatDate, KpiCard, layout,
  LoadingState, PageHeader, radius, Screen, Select, space, TaskStatusBadge, type, useToast, webFocus,
} from "@/theme";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { OrgGateScreen, useActiveOrg } from "../../components/admin/useActiveOrg";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";

type Load = { state: "loading" | "ok" | "error" | "forbidden"; data: WorkReportDto | null };
type DoneRow = WorkReportDto["done"][number];
type PendingRow = WorkReportDto["pending"][number];
const PAGE = 20;

// S8-REV-02: a nivel de módulo para que un re-render (p. ej. "Descargar PDF") no vuelva a montar las miniaturas
// ni a pedir las fotos a /files.
function PhotoSlot({ t, phase, mobile, openPhoto }: {
  t: DoneRow; phase: "BEFORE" | "AFTER"; mobile: boolean; openPhoto: (t: DoneRow, phase: "BEFORE" | "AFTER") => void;
}) {
  const photo = (phase === "BEFORE" ? t.before : t.after)[0];
  const name = phase === "BEFORE" ? "Antes" : "Después";
  const size = mobile ? { flex: 1, aspectRatio: 4 / 3 } : { width: 160, height: 120 };
  if (!photo) {
    return (
      <View testID="report-no-photo" style={[size, { borderRadius: radius.md, borderWidth: 1, borderStyle: "dashed", borderColor: color.border.subtle,
        backgroundColor: color.bg.sunken, alignItems: "center", justifyContent: "center", gap: space[1] }]}>
        <Ionicons name="image-outline" size={20} color={color.text.muted} />
        <Text style={[type.caption, { color: color.text.muted }]}>Sin foto</Text>
        <View style={{ position: "absolute", top: space[2], left: space[2] }}><Badge label={name} tone={phase === "BEFORE" ? "neutral" : "success"} size="sm" /></View>
      </View>
    );
  }
  return (
    <Pressable testID={`report-${phase === "BEFORE" ? "before" : "after"}-${t.id}`} onPress={() => openPhoto(t, phase)}
      accessibilityRole="button" accessibilityLabel={`Ver foto del ${name.toLowerCase()}: ${t.title}`}
      style={(s: any) => [size, { borderRadius: radius.md, overflow: "hidden", borderWidth: 1, borderColor: color.border.subtle }, webFocus(!!s.focused)]}>
      <AuthImage fileKey={photo.key} accessibilityLabel={`Foto del ${name.toLowerCase()}`} style={{ width: "100%", height: "100%" }} />
      <View style={{ position: "absolute", top: space[2], left: space[2] }}><Badge label={name} tone={phase === "BEFORE" ? "neutral" : "success"} size="sm" /></View>
    </Pressable>
  );
}

export default function BoardReportScreen() {
  const params = useLocalSearchParams<{ boardId?: string; orgId?: string; boardName?: string; from?: string; to?: string }>();
  const boardId = String(params.boardId ?? "");
  // UI-SUPERADMIN (SA-REV-01): el superadmin usa la empresa activa (toma `?orgId=`) y sus migas; los demás roles, igual.
  const active = useActiveOrg();
  const gated = !!active.gate;
  const orgId = active.isSuperadmin ? active.orgId : String(params.orgId ?? "");
  const router = useRouter();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const mobile = width < layout.breakpointMobile;

  const months = useMemo(() => lastMonths(), []);
  const initialMonth = months.find((m) => m.from === params.from && m.to === params.to);
  const [period, setPeriod] = useState<string>(params.from && params.to && !initialMonth ? CUSTOM : (initialMonth ?? months[0]).value);
  const [customFrom, setCustomFrom] = useState(String(params.from ?? months[0].from));
  const [customTo, setCustomTo] = useState(String(params.to ?? todayIso()));
  const range = period === CUSTOM ? { from: customFrom, to: customTo } : (() => {
    const m = months.find((x) => x.value === period) ?? months[0];
    return { from: m.from, to: m.to };
  })();
  const rangeError = period === CUSTOM ? periodError(customFrom, customTo) : null;

  const [report, setReport] = useState<Load>({ state: "loading", data: null });
  const [shown, setShown] = useState(PAGE);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [viewer, setViewer] = useState<{ list: AttachmentDto[]; index: number; title: string } | null>(null);

  const load = useCallback(async () => {
    if (!boardId || rangeError || gated) return;
    setReport((r) => ({ state: "loading", data: r.data }));
    setShown(PAGE);
    try {
      const q = `from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`;
      const data = (await apiAuth(`/board/boards/${encodeURIComponent(boardId)}/work-report?${q}`, "GET")) as WorkReportDto;
      setReport({ state: "ok", data });
    } catch (e: any) {
      console.error("No se pudo cargar el reporte de trabajo", e);
      setReport({ state: e?.status === 403 ? "forbidden" : "error", data: null });
    }
  }, [boardId, range.from, range.to, rangeError, gated]);

  useEffect(() => { load(); }, [load]);

  const boardName = report.data?.board.name || String(params.boardName ?? "") || "Condominio";
  const label = periodLabel(range.from, range.to);
  const tasksRoute = (taskId?: string) => ({ pathname: "/(company)/board-tasks", params: { boardId, orgId, boardName, ...(taskId ? { taskId } : {}) } }) as any;
  const goBoards = () => router.push("/(company)/boards" as any);

  const downloadPdf = async () => {
    setPdfBusy(true);
    try {
      const q = `from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`;
      await downloadAuthed(`/board/boards/${encodeURIComponent(boardId)}/work-report/pdf?${q}`, reportFileName(boardName, range.from, range.to));
      toast.show("Reporte descargado", "success");
    } catch (e) {
      console.error("No se pudo descargar el PDF del reporte", e);
      toast.show(pdfErrorMessage((e as { status?: number } | null)?.status), "error");
    } finally {
      setPdfBusy(false);
    }
  };

  const pdfButton = (
    <Button testID="report-pdf" icon="download-outline" label="Descargar PDF" loading={pdfBusy} loadingLabel="Generando PDF…"
      disabled={report.state === "loading" || !!rangeError || report.state === "forbidden"} onPress={downloadPdf} fullWidth={mobile} />
  );

  const openPhoto = (t: DoneRow, phase: "BEFORE" | "AFTER") => {
    const list: AttachmentDto[] = [
      ...t.before.map((p) => ({ ...p, phase: "BEFORE" as const })),
      ...t.after.map((p) => ({ ...p, phase: "AFTER" as const })),
    ];
    const idx = list.findIndex((p) => p.phase === phase);
    setViewer({ list, index: Math.max(0, idx), title: t.title });
  };

  /* ---------------- secciones ---------------- */

  const periodCard = (
    <Card>
      <View style={{ gap: space[3] }}>
        <View style={{ maxWidth: mobile ? undefined : 360 }}>
          <Select testID="report-period" label="Periodo" value={period}
            options={[...months.map((m) => ({ value: m.value, label: m.label })), { value: CUSTOM, label: "Elegir fechas…" }]}
            onChange={(v) => {
              if (v === CUSTOM) { setCustomFrom(range.from); setCustomTo(range.to > todayIso() ? todayIso() : range.to); }
              setPeriod(v);
            }} />
        </View>
        {period === CUSTOM ? (
          <View style={{ flexDirection: mobile ? "column" : "row", gap: space[3] }}>
            <View style={{ flex: mobile ? undefined : 1, maxWidth: mobile ? undefined : 240 }}>
              <DateField testID="report-from" label="Desde" value={customFrom} onChange={setCustomFrom} />
            </View>
            <View style={{ flex: mobile ? undefined : 1, maxWidth: mobile ? undefined : 240 }}>
              <DateField testID="report-to" label="Hasta" value={customTo} onChange={setCustomTo} />
            </View>
          </View>
        ) : null}
        {rangeError ? (
          <Text testID="report-period-error" accessibilityRole="alert" style={[type.caption, { color: color.feedback.error.fg }]}>{rangeError}</Text>
        ) : null}
        <Text style={[type.caption, { color: color.text.muted }]}>
          Las tareas terminadas se cuentan por su fecha de término. Los pendientes son los que siguen abiertos hoy.
        </Text>
      </View>
    </Card>
  );

  const kpis = (r: WorkReportDto | null, loading: boolean) => {
    const s = r?.summary;
    const items = [
      { id: "report-kpi-done", label: "Terminadas", value: String(s?.done ?? 0), tone: "success" as const, icon: "checkmark-circle" as const, caption: `en ${label}` },
      { id: "report-kpi-in-progress", label: "En curso", value: String(s?.inProgress ?? 0), tone: "warning" as const, icon: "play-circle-outline" as const, caption: undefined },
      { id: "report-kpi-pending", label: "Pendientes", value: String(s?.open ?? 0), tone: "info" as const, icon: "time-outline" as const,
        caption: pendingOverdueCaption(r?.pending) },
      { id: "report-kpi-avg", label: "Tiempo promedio de cierre", value: avgDays(s?.avgCloseDays), tone: "neutral" as const, icon: "timer-outline" as const, caption: "De creada a terminada" },
    ];
    return (
      <View style={{ gap: space[3] }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[4] }}>
          {items.map((k) => (
            <KpiCard key={k.id} testID={k.id} label={k.label} value={k.value} tone={k.tone} icon={k.icon} caption={k.caption} loading={loading}
              style={mobile ? { flexBasis: "45%", minWidth: 0 } : undefined} />
          ))}
        </View>
        {s && !loading ? <Text style={[type.body, { color: color.text.secondary }]}>{doneSentence(s.done, s.doneWithBeforeAfter)}</Text> : null}
      </View>
    );
  };

  const doneRow = (t: DoneRow, i: number) => {
    const extra = t.extraPhotos > 0 ? `+${t.extraPhotos} ${t.extraPhotos === 1 ? "foto" : "fotos"} en la tarea` : null;
    const meta = [`Terminada el ${formatDate(t.completedAt)}`, t.assigneeName || "Sin asignar", closeDaysText(t.closeDays)].filter(Boolean).join(" · ");
    return (
      <View key={t.id} testID={`report-task-${t.id}`} style={{ flexDirection: mobile ? "column" : "row", gap: space[4], paddingVertical: space[4],
        borderTopWidth: i === 0 ? 0 : 1, borderTopColor: color.border.subtle }}>
        <Pressable onPress={() => router.push(tasksRoute(t.id))} accessibilityRole="link" accessibilityLabel={`Ver la tarea ${t.title}`}
          style={(s: any) => [{ flex: 1, gap: space[1], borderRadius: radius.md, minHeight: layout.minTouch }, webFocus(!!s.focused)]}>
          <Text numberOfLines={2} style={[type.h3, { color: color.action.primary }]}>{t.title}</Text>
          <Text style={[type.caption, { color: color.text.secondary }]}>{meta}</Text>
          {t.description ? <Text numberOfLines={2} style={[type.body, { color: color.text.muted }]}>{t.description}</Text> : null}
          {extra ? <Text style={[type.caption, { color: color.text.muted }]}>{extra}</Text> : null}
        </Pressable>
        <View style={{ flexDirection: "row", gap: space[3], width: mobile ? "100%" : undefined }}>
          <PhotoSlot t={t} phase="BEFORE" mobile={mobile} openPhoto={openPhoto} />
          <PhotoSlot t={t} phase="AFTER" mobile={mobile} openPhoto={openPhoto} />
        </View>
      </View>
    );
  };

  const pendingSection = (rows: PendingRow[]) => {
    const top = rows.slice(0, 20);
    const asTask = (p: PendingRow): TaskDto => ({ id: p.id, boardId, title: p.title, status: p.status, dueDate: p.dueDate ?? null });
    return (
      <Card title={`Pendientes al ${formatDate(todayIso())}`} testID="report-pending">
        {!rows.length ? (
          <Text style={[type.caption, { color: color.text.muted }]}>No hay tareas pendientes.</Text>
        ) : mobile ? (
          <View style={{ gap: space[3] }}>
            {top.map((p) => <TaskCard key={p.id} task={asTask(p)} assigneeName={p.assigneeName} onPress={() => router.push(tasksRoute(p.id))} testID={`report-pending-${p.id}`} />)}
          </View>
        ) : (
          <DataTable<PendingRow> testID="report-pending-table" accessibilityLabel="Tareas pendientes" rows={top} rowKey={(p) => p.id}
            onRowPress={(p) => router.push(tasksRoute(p.id))} rowLabel={(p) => `Ver la tarea ${p.title}`}
            mobileRow={(p) => ({ title: p.title, subtitle: p.assigneeName || "Sin asignar", onPress: () => router.push(tasksRoute(p.id)) })}
            columns={[
              { key: "title", header: "Tarea", flex: 3, render: (p) => <Text numberOfLines={2} style={[type.body, { color: color.text.primary }]}>{p.title}</Text> },
              { key: "assignee", header: "Responsable", flex: 2, render: (p) => <AssigneeText name={p.assigneeName} /> },
              { key: "due", header: "Fecha límite", flex: 2, render: (p) => <DueBadge dueDate={p.dueDate} status={p.status} testID={`report-due-${p.id}`} /> },
              { key: "status", header: "Estado", flex: 2, render: (p) => <TaskStatusBadge status={p.status} size="sm" /> },
            ]} />
        )}
        {rows.length > 20 ? (
          <Button variant="ghost" label="Ver todas en Tareas" icon="arrow-forward" iconPosition="right" onPress={() => router.push(tasksRoute())} />
        ) : null}
      </Card>
    );
  };

  /* ---------------- render ---------------- */

  let body: React.ReactNode;
  if (report.state === "forbidden") {
    body = <EmptyState testID="report-forbidden" icon="lock-closed-outline" title="No tienes acceso a este condominio"
      description="Pide a la administración que te asigne este condominio." />;
  } else if (rangeError) {
    body = null;
  } else if (report.state === "error") {
    body = <ErrorState testID="report-error" message="No pudimos generar el reporte." onRetry={load} />;
  } else if (report.state === "loading" || !report.data) {
    body = (
      <View style={{ gap: space[6] }}>
        {kpis(null, true)}
        <LoadingState variant="list" rows={4} testID="report-loading" />
      </View>
    );
  } else {
    const r = report.data;
    if (!r.done.length && !r.pending.length) {
      body = <EmptyState testID="report-empty" icon="document-text-outline" title={`Sin trabajo registrado en ${label}`}
        description="No se terminaron tareas en este periodo y no hay pendientes. Elige otro periodo o registra el trabajo en Tareas."
        action={{ label: "Ir a tareas", onPress: () => router.push(tasksRoute()) }} />;
    } else {
      body = (
        <View style={{ gap: space[6] }}>
          {kpis(r, false)}
          {r.truncated ? <Banner testID="report-truncated" tone="info" message="El PDF incluye las fotos de las primeras 60 tareas; las demás aparecen en una lista al final." /> : null}
          <Card title={`Trabajo realizado (${r.done.length})`} testID="report-done-list">
            {!r.done.length ? (
              <Text style={[type.caption, { color: color.text.muted }]}>No se terminaron tareas en este periodo.</Text>
            ) : (
              <View>
                {r.done.slice(0, shown).map(doneRow)}
                {r.done.length > shown ? (
                  <Button variant="ghost" label="Ver más" testID="report-more" onPress={() => setShown((n) => n + PAGE)} />
                ) : null}
              </View>
            )}
          </Card>
          {pendingSection(r.pending)}
        </View>
      );
    }
  }

  if (active.gate) return <OrgGateScreen testID="board-report" title="Reporte de trabajo" active={active} />;

  return (
    <Screen testID="board-report" maxWidth={1120}>
      <PageHeader breadcrumb={[...(active.crumbs ?? []), { label: "Condominios", onPress: goBoards }, { label: boardName }, { label: "Tareas", onPress: () => router.push(tasksRoute()) }]}
        title="Reporte de trabajo" subtitle={`${boardName} · Para compartir con el comité`} actions={mobile ? undefined : pdfButton} />
      {mobile ? <View style={{ marginTop: -space[3], marginBottom: space[5] }}>{pdfButton}</View> : null}
      <View style={{ gap: space[6] }}>
        {periodCard}
        {body}
      </View>
      <EvidenceViewer items={viewer?.list ?? []} index={viewer?.index ?? 0} visible={!!viewer} onClose={() => setViewer(null)}
        userName={() => ""} captionFor={(a) => `${a.phase === "BEFORE" ? "Antes" : "Después"} · ${viewer?.title ?? ""}`} />
    </Screen>
  );
}
