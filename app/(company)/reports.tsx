// app/(company)/reports.tsx
// S9-05 (sprint-9-diseno-reportes.md): Reportes del ADMINISTRADOR / SUPERVISOR. "¿Cómo va mi cartera de condominios
// este mes y cuál necesito atender?". Filtros mes + condominio (en la URL), "Necesitan atención" y tres pestañas
// (Cobranza, Gastos, Trabajo) con KPIs, gráficas con View del tema y tabla por condominio que lleva al detalle.
// Cada fuente es un bloque D-6 independiente (carga / error con Reintentar / vacío). El alcance (SUPERVISOR) lo
// resuelve el servidor; la organización es la del JWT (me.orgs[0]). Nunca se muestran ids, enums ni ISO.
import { useLocalSearchParams, useRouter } from "expo-router";
import Head from "expo-router/head";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Text, useWindowDimensions, View } from "react-native";
import {
  Badge, Button, Card, DataTable, EmptyState, ErrorState, IconButton, KpiCard, ListRow, LoadingState, PageHeader, Screen,
  Select, Skeleton, Tabs, color, formatDate, formatMoney, layout, space, type, useToast,
} from "@/theme";
import { ColumnChart, HBarList, Legend } from "../../components/reports/Bars";
import { apiAuth } from "../../lib/api";
import { formatPercent, periodLabel, periodMonth } from "../../lib/billingStats";
import { downloadAuthed, saveBlob } from "../../lib/download";
import { highestRoleInOrg } from "../../lib/rbac";
import {
  BoardLite, CategoryDto, CollectionDto, ExpenseDto, ReportsTab, TABS, WorkDto, attention, categoryRows, collectionCsv,
  collectionRows, collectionTone, collectionTotals, csvFileName, expenseRows, expensesCsv, isValidPeriod, periodOptions,
  periodRange, periodShort, toBoards, trendPeriods, weeksOfMonth, workRows, workTotals,
} from "../../lib/reports";
import { avgDays } from "../../lib/workReport";
import { useApp } from "../../lib/store";
import { OrgGateScreen, useActiveOrg } from "../../components/admin/useActiveOrg";

/* ---------------- Fuente de datos con estados D-6 ---------------- */

type Fail = "error" | "forbidden";
type Source<T> = { data: T | null; loading: boolean; error: Fail | null; reload: () => void };

/** Pide `load` cuando cambia `key` (null = todavía no). Conserva lo anterior mientras carga; descarta respuestas viejas. */
function useSource<T>(key: string | null, load: () => Promise<T>, label: string): Source<T> {
  const [s, setS] = useState<{ data: T | null; loading: boolean; error: Fail | null }>({ data: null, loading: key !== null, error: null });
  const seq = useRef(0);
  const loadRef = useRef(load);
  loadRef.current = load;
  const run = useCallback(async () => {
    const id = ++seq.current;
    setS((p) => ({ ...p, loading: true, error: null }));
    try {
      const data = await loadRef.current();
      if (id === seq.current) setS({ data, loading: false, error: null });
    } catch (e: any) {
      console.warn(`[Reports] falló ${label}`, e?.status ?? "", e?.message ?? e);
      if (id === seq.current) setS({ data: null, loading: false, error: e?.status === 403 ? "forbidden" : "error" });
    }
  }, [label]);
  useEffect(() => { if (key !== null) run(); }, [key, run]);
  return { ...s, reload: run };
}

const list = <T,>(raw: unknown): T[] => (Array.isArray(raw) ? (raw as T[]) : []);
const FORBIDDEN = "No tienes acceso a estos reportes.";

/** Dinero con signo "−" (U+2212) cuando es negativo. */
const signedMoney = (n: number, decimals: 0 | 2 = 2) => (n < 0 ? `−${formatMoney(-n, { decimals })}` : formatMoney(n, { decimals }));

/** Error / 403 de un bloque. */
function BlockError({ fail, what, onRetry, testID }: { fail: Fail; what: string; onRetry: () => void; testID: string }) {
  return fail === "forbidden"
    ? <ErrorState testID={testID} compact message={FORBIDDEN} description="Si necesitas verlos, pídelo al administrador de tu empresa." />
    : <ErrorState testID={testID} compact message={`No pudimos cargar ${what}.`} onRetry={onRetry} />;
}

/** Rejilla de KPIs: 4 por fila en escritorio, 2×2 en móvil. */
function KpiGrid({ children, cols }: { children: React.ReactNode[]; cols: number }) {
  const rows: React.ReactNode[][] = [];
  for (let i = 0; i < children.length; i += cols) rows.push(children.slice(i, i + cols));
  return (
    <View style={{ gap: space[3] }}>
      {rows.map((r, i) => <View key={i} style={{ flexDirection: "row", gap: space[3] }}>{r}</View>)}
    </View>
  );
}
const kpiStyle = { flexBasis: 0, minWidth: 0 } as const;

/** Título de sección dentro de una pestaña. */
function Section({ title, caption, children, testID }: { title: string; caption?: string; children: React.ReactNode; testID?: string }) {
  return (
    <Card testID={testID}>
      <View style={{ gap: 2 }}>
        <Text accessibilityRole="header" aria-level={2} style={[type.h3, { color: color.text.primary }]}>{title}</Text>
        {!!caption && <Text style={[type.caption, { color: color.text.muted }]}>{caption}</Text>}
      </View>
      {children}
    </Card>
  );
}

function ChartSkeleton() {
  return <Skeleton width="100%" height={160} />;
}

export default function Reports() {
  const router = useRouter();
  const params = useLocalSearchParams<{ period?: string; boardId?: string; tab?: string }>();
  const { me } = useApp();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const isMobile = width < layout.breakpointMobile;
  const kpiCols = isMobile ? 2 : 4;

  const active = useActiveOrg();
  const orgId = active.orgId;
  const isSupervisor = highestRoleInOrg(me, orgId) === "SUPERVISOR";

  const options = useMemo(() => periodOptions(), []);
  const period = isValidPeriod(params.period) ? params.period : options[0].value;
  const tab: ReportsTab = TABS.includes(params.tab as ReportsTab) ? (params.tab as ReportsTab) : "collection";
  const range = useMemo(() => periodRange(period), [period]);
  const monthName = periodMonth(period);
  const monthYear = periodLabel(period);

  const setFilter = (p: { period?: string; boardId?: string; tab?: ReportsTab }) => router.setParams(p as any);

  // Pestañas ya abiertas: Trabajo y las categorías de Gastos se piden solo al abrir su pestaña.
  const [visited, setVisited] = useState<Set<ReportsTab>>(() => new Set([tab]));
  useEffect(() => { setVisited((v) => (v.has(tab) ? v : new Set([...v, tab]))); }, [tab]);

  /* ---------- Fuentes ---------- */
  const boardsSrc = useSource<BoardLite[]>(orgId || null,
    async () => toBoards(await apiAuth(`/board/boards?orgId=${encodeURIComponent(orgId)}&size=200`, "GET")), "board/boards");
  const boards = boardsSrc.data ?? [];
  const selected = boards.find((b) => b.id === params.boardId) ?? null;
  const visibleBoards = selected ? [selected] : boards;
  const ready = !!boardsSrc.data;

  const q = `orgId=${encodeURIComponent(orgId)}`;
  const collectionSrc = useSource<CollectionDto[]>(ready ? period : null,
    async () => list<CollectionDto>(await apiAuth(`/billing/stats/collection-by-board?${q}&period=${period}`, "GET")), "collection-by-board");
  const expensesSrc = useSource<ExpenseDto[]>(ready ? period : null,
    async () => list<ExpenseDto>(await apiAuth(`/billing/stats/expenses-by-board?${q}&period=${period}`, "GET")), "expenses-by-board");
  const categoriesSrc = useSource<CategoryDto[]>(ready && visited.has("expenses") ? `${period}|${selected?.id ?? ""}` : null,
    async () => list<CategoryDto>(await apiAuth(
      `/billing/stats/expenses-by-category?${q}&period=${period}${selected ? `&boardId=${encodeURIComponent(selected.id)}` : ""}`, "GET")),
    "expenses-by-category");
  const workSrc = useSource<WorkDto>(ready && visited.has("work") ? period : null,
    async () => ((await apiAuth(`/board/reports?${q}&from=${range.from}&to=${range.to}`, "GET")) ?? {}) as WorkDto, "board/reports");
  // "Cobrado por mes": los 5 meses anteriores (el del periodo ya lo trae collectionSrc), al abrir Cobranza y con
  // la cobranza del periodo cargada.
  const trendSrc = useSource<Record<string, CollectionDto[]>>(
    ready && visited.has("collection") && collectionSrc.data ? period : null,
    async () => {
      const prev = trendPeriods(period).slice(0, -1);
      const res = await Promise.all(prev.map((p) => apiAuth(`/billing/stats/collection-by-board?${q}&period=${p}`, "GET")));
      return Object.fromEntries(prev.map((p, i) => [p, list<CollectionDto>(res[i])]));
    }, "collection-by-board (tendencia)");

  /* ---------- Datos derivados ---------- */
  const colRows = useMemo(() => collectionRows(visibleBoards, collectionSrc.data), [visibleBoards, collectionSrc.data]);
  const colTot = collectionTotals(colRows);
  const expRows = useMemo(() => expenseRows(visibleBoards, expensesSrc.data, collectionSrc.data), [visibleBoards, expensesSrc.data, collectionSrc.data]);
  const expTotal = expRows.reduce((s, r) => s + r.expenses, 0);
  const cats = useMemo(() => categoryRows(categoriesSrc.data), [categoriesSrc.data]);
  const wRows = useMemo(() => workRows(visibleBoards, workSrc.data), [visibleBoards, workSrc.data]);
  const wTot = selected ? workTotals(wRows) : {
    open: workSrc.data?.open ?? 0, inProgress: workSrc.data?.inProgress ?? 0, overdue: workSrc.data?.overdue ?? 0, done: workSrc.data?.doneInPeriod ?? 0,
  };
  const attentionItems = useMemo(() => (selected ? [] : attention(boards, {
    collection: collectionSrc.data, expenses: expensesSrc.data, work: workSrc.data,
  })), [selected, boards, collectionSrc.data, expensesSrc.data, workSrc.data]);

  /* ---------- Navegación ---------- */
  const boardParams = (b: { boardId: string; name: string }) => ({ boardId: b.boardId, orgId, boardName: b.name });
  const go = (pathname: string, p: Record<string, string>) => router.push({ pathname, params: p } as any);

  /* ---------- Exportación ---------- */
  const [exporting, setExporting] = useState(false);
  const exportCsv = async () => {
    setExporting(true);
    try {
      if (tab === "work") {
        await downloadAuthed(`/board/reports/export/csv?${q}&from=${range.from}&to=${range.to}`, csvFileName("trabajo", period));
      } else {
        const text = tab === "collection" ? collectionCsv(colRows) : expensesCsv(expRows);
        const name = csvFileName(tab === "collection" ? "cobranza" : "gastos", period, selected?.name);
        await saveBlob(new Blob([text], { type: "text/csv;charset=utf-8" }), name);
      }
    } catch (e: any) {
      console.warn("[Reports] falló la exportación", e?.status ?? "", e?.message ?? e);
      toast.show("No pudimos descargar el archivo.", "error");
    } finally {
      setExporting(false);
    }
  };

  /* ---------- Pestaña Cobranza ---------- */
  const rateTone = collectionTone(colTot.pct);
  const collectionTab = () => {
    const src = collectionSrc;
    if (src.error) return <Card><BlockError fail={src.error} what="la cobranza" onRetry={src.reload} testID="reports-error-collection" /></Card>;
    if (!src.data) return <View testID="reports-loading-collection" style={{ gap: space[4] }}><LoadingState variant="cards" rows={4} /><ChartSkeleton /><LoadingState variant="list" /></View>;
    if (colTot.billed <= 0) {
      return <Card><EmptyState testID="reports-empty-collection" icon="receipt-outline" title={`Sin cuotas en ${monthYear}`}
        description="Cuando generes las cuotas del mes, aquí verás cuánto se ha cobrado." /></Card>;
    }
    const billedRows = colRows.filter((r) => r.billed > 0);
    const trend = trendPeriods(period).map((p) => {
      const raw = p === period ? src.data : trendSrc.data?.[p];
      const rows = collectionRows(visibleBoards, raw);
      const t = collectionTotals(rows);
      return { key: p, label: periodShort(p), value: t.collected, trackValue: t.billed, valueLabel: t.billed > 0 ? `${Math.round(t.pct)} %` : "—" };
    });
    return (
      <View style={{ gap: space[4] }}>
        <KpiGrid cols={kpiCols}>{[
          <KpiCard key="b" testID="reports-kpi-billed" style={kpiStyle} label="Facturado" icon="document-text-outline" loading={src.loading}
            value={formatMoney(colTot.billed, { decimals: 0 })} caption={`Cuotas de ${monthName}`} />,
          <KpiCard key="c" testID="reports-kpi-collected" style={kpiStyle} label="Cobrado" tone="success" icon="cash-outline" loading={src.loading}
            value={formatMoney(colTot.collected, { decimals: 0 })} caption="de esas cuotas" />,
          <KpiCard key="p" testID="reports-kpi-pending" style={kpiStyle} label="Pendiente de cobro" tone={colTot.pending > 0 ? "warning" : "neutral"} icon="time-outline"
            loading={src.loading} value={formatMoney(colTot.pending, { decimals: 0 })}
            caption={`${colTot.withBalance} ${colTot.withBalance === 1 ? "condominio" : "condominios"} con saldo`} />,
          <KpiCard key="r" testID="reports-kpi-rate" style={kpiStyle} label="Cobranza" tone={rateTone.tone} icon="pie-chart-outline" loading={src.loading}
            value={formatPercent(colTot.pct)}
            caption={<Badge testID="reports-kpi-rate-tone" size="sm" tone={rateTone.tone} icon={rateTone.icon} label={rateTone.label} />} />,
        ]}</KpiGrid>
        <Section title="Cobranza por condominio" caption={`Cobrado contra facturado de las cuotas de ${monthYear}, de peor a mejor.`}>
          <HBarList testID="reports-chart-collection"
            accessibilityLabel={`Cobranza por condominio: ${billedRows.map((r) => `${r.name} ${formatPercent(r.pct)}`).join(", ")}.`}
            items={billedRows.map((r) => {
              const t = collectionTone(r.pct);
              return { key: r.boardId, label: r.name, pct: r.pct, tone: t.tone === "neutral" ? undefined : t.tone,
                valueLabel: `${formatPercent(r.pct)} · ${formatMoney(r.collected, { decimals: 0 })} de ${formatMoney(r.billed, { decimals: 0 })}`,
                badge: { label: t.label, tone: t.tone, icon: t.icon } };
            })} />
        </Section>
        {width >= 360 && (
          <Section title="Cobrado por mes" caption={`Últimos 6 meses hasta ${monthYear}. El % es lo cobrado de lo facturado.`}>
            {trendSrc.error ? <BlockError fail={trendSrc.error} what="los meses anteriores" onRetry={trendSrc.reload} testID="reports-error-collection-trend" />
              : !trendSrc.data ? <ChartSkeleton /> : (
                <View style={{ gap: space[3] }}>
                  <ColumnChart testID="reports-chart-collection-trend"
                    accessibilityLabel={`Cobrado por mes: ${trend.map((t) => `${t.label} ${formatMoney(t.value, { decimals: 0 })} de ${formatMoney(t.trackValue, { decimals: 0 })}`).join(", ")}.`}
                    items={trend} />
                  <Legend items={[{ label: "Cobrado", swatch: color.action.primary }, { label: "Facturado", swatch: color.bg.sunken }]} />
                </View>
              )}
          </Section>
        )}
        <Card title="Detalle por condominio" padding="none" testID="reports-table-collection-card">
          {/* S11-06: columna "Acciones" con el reporte financiero; la fila deja de ser pulsable (sin pulsables anidados). */}
          <DataTable testID="reports-table-collection" accessibilityLabel={`Cobranza por condominio de ${monthYear}`}
            rows={colRows} rowKey={(r) => r.boardId}
            columns={[
              { key: "name", header: "Condominio", flex: 2, render: (r) => <Text numberOfLines={1} style={[type.bodyStrong, { color: color.text.primary }]}>{r.name}</Text> },
              { key: "billed", header: "Facturado", align: "right", render: (r) => formatMoney(r.billed) },
              { key: "collected", header: "Cobrado", align: "right", render: (r) => formatMoney(r.collected) },
              { key: "pending", header: "Pendiente", align: "right", render: (r) => formatMoney(r.pending) },
              { key: "rate", header: "Cobranza", align: "right", render: (r) => rateBadge(r.billed, r.pct) },
              { key: "actions", header: "Acciones", flex: 2.6, render: (r) => boardActions(r, "billing") },
            ]}
            mobileRow={(r) => ({
              title: r.name,
              subtitle: r.billed > 0 ? `${formatMoney(r.collected, { decimals: 0 })} de ${formatMoney(r.billed, { decimals: 0 })}` : "Sin cuotas este mes",
              trailing: rateBadge(r.billed, r.pct),
              onPress: () => go("/(company)/board-billing", boardParams(r)),
              actions: financeAction(r, true),
            })} />
        </Card>
      </View>
    );
  };

  /* ---------- S11-06: acciones por condominio (cobranza / egresos y reporte financiero del mes del filtro) ---------- */
  const financeAction = (r: { boardId: string; name: string }, _mobileRow = false) => (
    <Button testID={`reports-finance-report-${r.boardId}`} variant="ghost" icon="stats-chart-outline" label="Reporte financiero"
      accessibilityLabel={`Reporte financiero de ${r.name}`}
      onPress={() => go("/(company)/board-finance-report", { ...boardParams(r), period })} />
  );
  const boardActions = (r: { boardId: string; name: string }, to: "billing" | "expenses") => (
    <View style={{ flexDirection: "row", gap: space[1], flexWrap: "wrap", justifyContent: "flex-end" }}>
      <Button testID={`reports-go-${to}-${r.boardId}`} variant="ghost" label={to === "billing" ? "Ver cobranza" : "Ver egresos"}
        accessibilityLabel={`${to === "billing" ? "Ver cobranza" : "Ver egresos"} de ${r.name}`}
        onPress={() => go(to === "billing" ? "/(company)/board-billing" : "/(company)/board-expenses", boardParams(r))} />
      {financeAction(r)}
    </View>
  );

  /* ---------- Pestaña Gastos ---------- */
  const balance = colTot.collected - expTotal;
  const expensesTab = () => {
    const src = expensesSrc;
    const fail = src.error ?? (collectionSrc.error ? collectionSrc.error : null);
    if (fail) {
      const retry = () => { if (src.error) src.reload(); if (collectionSrc.error) collectionSrc.reload(); };
      return <Card><BlockError fail={fail} what="los gastos" onRetry={retry} testID="reports-error-expenses" /></Card>;
    }
    if (!src.data || !collectionSrc.data) return <View testID="reports-loading-expenses" style={{ gap: space[4] }}><LoadingState variant="cards" rows={3} /><ChartSkeleton /><LoadingState variant="list" /></View>;
    if (expTotal <= 0) {
      return <Card><EmptyState testID="reports-empty-expenses" icon="wallet-outline" title={`Sin egresos en ${monthYear}`}
        description="Los egresos que registres en cada condominio aparecerán aquí." /></Card>;
    }
    const loading = src.loading || collectionSrc.loading;
    return (
      <View style={{ gap: space[4] }}>
        <KpiGrid cols={isMobile ? 2 : 3}>{[
          <KpiCard key="e" testID="reports-kpi-expenses" style={kpiStyle} label="Egresos" icon="wallet-outline" loading={loading}
            value={formatMoney(expTotal, { decimals: 0 })} caption={monthYear} />,
          <KpiCard key="c" testID="reports-kpi-collected-2" style={kpiStyle} label="Cobrado" tone="success" icon="cash-outline" loading={loading}
            value={formatMoney(colTot.collected, { decimals: 0 })} caption="Cuotas del mes" />,
          ...(isMobile ? [] : [balanceKpi(loading)]),
        ]}</KpiGrid>
        {isMobile && <View style={{ flexDirection: "row" }}>{balanceKpi(loading)}</View>}
        <Section title="¿En qué se gastó?" caption={`Egresos por categoría en ${monthYear}${selected ? ` · ${selected.name}` : ""}.`}>
          {categoriesSrc.error ? <BlockError fail={categoriesSrc.error} what="las categorías" onRetry={categoriesSrc.reload} testID="reports-error-categories" />
            : !categoriesSrc.data ? <ChartSkeleton /> : cats.length === 0 ? (
              <Text style={[type.body, { color: color.text.muted }]}>Sin egresos por categoría en este periodo.</Text>
            ) : (
              <HBarList testID="reports-chart-categories"
                accessibilityLabel={`¿En qué se gastó?: ${cats.map((c) => `${c.label} ${formatMoney(c.total, { decimals: 0 })}`).join(", ")}.`}
                items={cats.map((c) => ({ key: c.key, label: c.label, pct: (c.total / cats[0].total) * 100,
                  valueLabel: `${formatMoney(c.total, { decimals: 0 })} · ${formatPercent(c.share)}` }))} />
            )}
        </Section>
        <Card title="Detalle por condominio" padding="none">
          <DataTable testID="reports-table-expenses" accessibilityLabel={`Egresos por condominio de ${monthYear}`}
            rows={expRows} rowKey={(r) => r.boardId}
            columns={[
              { key: "name", header: "Condominio", flex: 2, render: (r) => <Text numberOfLines={1} style={[type.bodyStrong, { color: color.text.primary }]}>{r.name}</Text> },
              { key: "expenses", header: "Egresos", align: "right", render: (r) => formatMoney(r.expenses) },
              { key: "collected", header: "Cobrado", align: "right", render: (r) => formatMoney(r.collected) },
              { key: "balance", header: "Cobrado menos egresos", flex: 1.4, align: "right", render: (r) => signedText(r.balance) },
              { key: "share", header: "% del total de egresos", flex: 1.2, align: "right", render: (r) => formatPercent(r.share) },
              { key: "actions", header: "Acciones", flex: 2.6, render: (r) => boardActions(r, "expenses") },
            ]}
            mobileRow={(r) => ({
              title: r.name,
              subtitle: `Egresos ${formatMoney(r.expenses, { decimals: 0 })} · ${formatPercent(r.share)} del total`,
              trailing: signedText(r.balance),
              onPress: () => go("/(company)/board-expenses", boardParams(r)),
              actions: financeAction(r, true),
            })} />
        </Card>
      </View>
    );
  };
  function balanceKpi(loading: boolean) {
    const ok = balance >= 0;
    return (
      <KpiCard key="bal" testID="reports-kpi-balance" style={kpiStyle} label="Cobrado menos egresos" tone={ok ? "success" : "error"}
        icon={ok ? "trending-up-outline" : "trending-down-outline"} loading={loading} value={signedMoney(balance, 0)}
        caption={ok ? "Alcanzó para los gastos" : `Faltaron ${formatMoney(-balance, { decimals: 0 })}`} />
    );
  }

  /* ---------- Pestaña Trabajo ---------- */
  const workTab = () => {
    const src = workSrc;
    if (src.error) return <Card><BlockError fail={src.error} what="el trabajo" onRetry={src.reload} testID="reports-error-work" /></Card>;
    if (!src.data) return <View testID="reports-loading-work" style={{ gap: space[4] }}><LoadingState variant="cards" rows={4} /><ChartSkeleton /><LoadingState variant="list" /></View>;
    if (wTot.open === 0 && wTot.done === 0) {
      return <Card><EmptyState testID="reports-empty-work" icon="checkmark-done-outline" title={`Sin tareas en ${monthYear}`}
        description="No hay tareas abiertas ni terminadas en este periodo." /></Card>;
    }
    const perDay = selected ? null : src.data.perDayDone; // por condominio no hay serie diaria: no se dibuja
    const weeks = perDay ? weeksOfMonth(period, perDay) : [];
    const reportParams = (r: { boardId: string; name: string }) => ({ ...boardParams(r), from: range.from, to: range.monthEnd });
    return (
      <View style={{ gap: space[4] }}>
        <Text testID="reports-work-caption" style={[type.caption, { color: color.text.muted }]}>
          {`Abiertas y vencidas al ${formatDate(new Date())}; terminadas en ${monthYear}.`}
        </Text>
        <KpiGrid cols={kpiCols}>{[
          <KpiCard key="o" testID="reports-kpi-open" style={kpiStyle} label="Abiertas" tone="info" icon="time-outline" loading={src.loading}
            value={String(wTot.open)} caption={`${wTot.inProgress} en curso`} />,
          <KpiCard key="v" testID="reports-kpi-overdue" style={kpiStyle} label="Vencidas" tone={wTot.overdue > 0 ? "error" : "neutral"} icon="alert-circle-outline"
            loading={src.loading} value={String(wTot.overdue)} caption={wTot.overdue > 0 ? "con fecha límite pasada" : "Ninguna vencida"} />,
          <KpiCard key="d" testID="reports-kpi-done" style={kpiStyle} label="Terminadas" tone="success" icon="checkmark-circle" loading={src.loading}
            value={String(wTot.done)} caption={`en ${monthName}`} />,
          <KpiCard key="a" testID="reports-kpi-avg" style={kpiStyle} label="Tiempo de cierre" icon="hourglass-outline" loading={src.loading}
            value={selected ? "—" : avgDays(src.data.avgCloseDays)} caption={selected ? "solo para todos los condominios" : "promedio de las terminadas"} />,
        ]}</KpiGrid>
        {perDay && (
          <Section title="Terminadas por semana" caption={`Semanas de lunes a domingo de ${monthYear}.`}>
            <ColumnChart testID="reports-chart-done-weekly" fill={color.feedback.success.solid}
              accessibilityLabel={`Terminadas por semana: ${weeks.map((w) => `${w.label} ${w.value}`).join(", ")}.`}
              items={weeks.map((w) => ({ key: w.key, label: w.label, value: w.value, valueLabel: String(w.value) }))} />
          </Section>
        )}
        <Card title="Detalle por condominio" padding="none">
          <DataTable testID="reports-table-work" accessibilityLabel={`Trabajo por condominio de ${monthYear}`}
            rows={wRows} rowKey={(r) => r.boardId}
            columns={[
              { key: "name", header: "Condominio", flex: 2, render: (r) => <Text numberOfLines={1} style={[type.bodyStrong, { color: color.text.primary }]}>{r.name}</Text> },
              { key: "open", header: "Abiertas", align: "right", render: (r) => String(r.open) },
              { key: "overdue", header: "Vencidas", align: "right", render: (r) => r.overdue > 0
                ? <Badge size="sm" tone="error" icon="alert-circle-outline" label={String(r.overdue)} />
                : <Text style={[type.body, { color: color.text.muted }]}>0</Text> },
              { key: "done", header: "Terminadas", align: "right", render: (r) => String(r.done) },
              { key: "actions", header: "Acciones", flex: 3.2, render: (r) => (
                <View style={{ flexDirection: "row", gap: space[1], flexWrap: "wrap" }}>
                  <Button testID={`reports-work-tasks-${r.boardId}`} variant="ghost" label="Ver tareas" accessibilityLabel={`Ver tareas de ${r.name}`}
                    onPress={() => go("/(company)/board-tasks", boardParams(r))} />
                  <Button testID={`reports-work-report-${r.boardId}`} variant="ghost" icon="document-text-outline" label="Reporte de trabajo"
                    accessibilityLabel={`Reporte de trabajo de ${r.name}`} onPress={() => go("/(company)/board-report", reportParams(r))} />
                </View>
              ) },
            ]}
            // Móvil: dos botones de ícono en lugar de fila pulsable con un botón dentro (axe: nested-interactive).
            mobileRow={(r) => ({
              title: r.name,
              subtitle: `${r.open} abiertas · ${r.overdue} vencidas · ${r.done} terminadas`,
              trailing: (
                <View style={{ flexDirection: "row", gap: space[2] }}>
                  <IconButton testID={`reports-work-tasks-${r.boardId}`} icon="list-outline" accessibilityLabel={`Ver tareas de ${r.name}`}
                    onPress={() => go("/(company)/board-tasks", boardParams(r))} />
                  <IconButton testID={`reports-work-report-${r.boardId}`} icon="document-text-outline"
                    accessibilityLabel={`Reporte de trabajo de ${r.name}`} onPress={() => go("/(company)/board-report", reportParams(r))} />
                </View>
              ),
            })} />
        </Card>
      </View>
    );
  };

  /* ---------- Página ---------- */
  const subtitle = isSupervisor
    ? "Cobranza, gastos y trabajo de los condominios que supervisas."
    : "Cobranza, gastos y trabajo de tus condominios por mes.";
  const exportButton = (
    <Button testID="reports-csv" variant="secondary" icon="download-outline" label="Exportar CSV" loading={exporting}
      onPress={exportCsv} fullWidth={isMobile} disabled={!ready} />
  );

  let body: React.ReactNode;
  if (boardsSrc.error) {
    body = <Card><BlockError fail={boardsSrc.error} what="tus condominios" onRetry={boardsSrc.reload} testID="reports-error-boards" /></Card>;
  } else if (!ready) {
    body = <LoadingState testID="reports-loading-boards" variant="cards" rows={4} />;
  } else if (boards.length === 0) {
    body = <Card><EmptyState testID="reports-empty-boards" icon="business-outline" title="Aún no tienes condominios"
      action={{ label: "Ir a Condominios", onPress: () => router.push("/(company)/boards") }} /></Card>;
  } else {
    body = (
      <View style={{ gap: space[4] }}>
        <Card testID="reports-filters">
          <View style={{ flexDirection: isMobile ? "column" : "row", gap: space[4] }}>
            <View style={{ width: isMobile ? "100%" : 280 }}>
              <Select testID="reports-period" label="Periodo" value={period} options={options} onChange={(v) => setFilter({ period: v })} />
            </View>
            <View style={{ width: isMobile ? "100%" : 280 }}>
              <Select testID="reports-board" label="Condominio" value={selected?.id ?? ""}
                options={[{ value: "", label: "Todos los condominios" }, ...boards.map((b) => ({ value: b.id, label: b.name }))]}
                onChange={(v) => setFilter({ boardId: v || undefined })} />
            </View>
          </View>
        </Card>

        {attentionItems.length > 0 && (
          <Card testID="reports-attention" padding="none">
            <View style={{ paddingHorizontal: space[4], paddingTop: space[4], gap: 2 }}>
              <Text accessibilityRole="header" aria-level={2} style={[type.h3, { color: color.text.primary }]}>Necesitan atención</Text>
              <Text style={[type.caption, { color: color.text.muted }]}>{`Condominios con focos rojos en ${monthYear}.`}</Text>
            </View>
            <View>
              {attentionItems.map((it, i) => (
                <ListRow key={it.boardId} testID={`reports-attention-${it.boardId}`} leadingIcon="alert-circle-outline" leadingTone="error"
                  title={it.name} subtitle={it.reasons.map((r) => r.text).join(" · ")} last={i === attentionItems.length - 1}
                  onPress={() => setFilter({ tab: it.reasons[0].tab, boardId: it.boardId })} />
              ))}
            </View>
          </Card>
        )}

        <View testID="reports-tabs">
          <Tabs<ReportsTab> value={tab} onChange={(v) => setFilter({ tab: v })} items={[
            { value: "collection", label: "Cobranza", testID: "reports-tab-collection" },
            { value: "expenses", label: "Gastos", testID: "reports-tab-expenses" },
            { value: "work", label: "Trabajo", testID: "reports-tab-work" },
          ]} />
        </View>
        <View testID={`reports-panel-${tab}`}>
          {tab === "collection" ? collectionTab() : tab === "expenses" ? expensesTab() : workTab()}
        </View>
      </View>
    );
  }

  if (active.gate) return <OrgGateScreen testID="reports" title="Reportes" active={active} />;
  return (
    <Screen testID="reports">
      <Head><title>Reportes · condomina</title></Head>
      <PageHeader testID="reports-header" breadcrumb={active.crumbs} title="Reportes" subtitle={subtitle} actions={isMobile ? undefined : exportButton} />
      {isMobile && <View style={{ marginTop: -space[3], marginBottom: space[4] }}>{exportButton}</View>}
      {body}
    </Screen>
  );
}

/** Badge del % de cobranza (texto + ícono + tono) o "Sin cuotas" neutral. */
function rateBadge(billed: number, pct: number) {
  if (billed <= 0) return <Badge size="sm" tone="neutral" label="Sin cuotas" />;
  const t = collectionTone(pct);
  return <Badge size="sm" tone={t.tone} icon={t.icon} label={`${formatPercent(pct)} · ${t.label}`} />;
}

/** Monto con "−" y tono error si es negativo. */
function signedText(n: number) {
  return (
    <Text style={[type.amount, { color: n < 0 ? color.feedback.error.fg : color.text.primary, textAlign: "right" }]}>{signedMoney(n)}</Text>
  );
}
