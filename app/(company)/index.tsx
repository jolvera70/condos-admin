// app/(company)/index.tsx
// S5-02 (S3-08, ARQ-30): panel general del administrador centrado en cobranza. Fila 1: KPIs de cobranza del
// periodo (GET /billing/stats/summary). Fila 2: "Pendientes de hoy" (solo pagos por conciliar) y la tabla de
// condominios con su barra de cobranza (GET /board/boards unido por boardId en el cliente).
import { useRouter } from "expo-router";
import Head from "expo-router/head";
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import {
  Badge, Button, Card, DataTable, EmptyState, ErrorState, IconButton, KpiCard, LoadingState, PageHeader, Screen,
  color, formatMoney, layout, radius, space, type, webFocus,
} from "@/theme";
import { PaymentInfoChangesBanner } from "../../components/PaymentInfoChangesBanner";
import { apiAuth } from "../../lib/api";
import {
  BoardLite, BoardRowVm, boardToReconcile, collectedDelta, currentPeriod, formatPercent, isDelinquencyHigh,
  joinBoards, periodLabel, periodMonth, shiftPeriod,
} from "../../lib/billingStats";
import { Role, highestRoleInOrg } from "../../lib/rbac";
import { useApp } from "../../lib/store";
import type { BillingSummary } from "../../lib/types/api";

/** Barra de cobranza: índigo-600 de 8 px sobre cantera-100, con el porcentaje a la derecha. */
function CollectionBar({ value, name }: { value: number; name: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space[2], width: "100%" }}>
      <View accessibilityRole="progressbar" aria-label={`Cobranza de ${name}`} accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}
        style={{ flex: 1, height: 8, borderRadius: radius.pill, backgroundColor: color.bg.sunken, overflow: "hidden" }}>
        <View style={{ width: `${pct}%`, height: "100%", backgroundColor: color.action.primary }} />
      </View>
      <Text style={[type.caption, { color: color.text.secondary, minWidth: 44, textAlign: "right", fontVariant: ["tabular-nums"] }]}>{`${Math.round(pct)} %`}</Text>
    </View>
  );
}

/** Selector de periodo: mes anterior / siguiente (no pasa del mes actual). */
function PeriodSelect({ period, max, onChange }: { period: string; max: string; onChange: (p: string) => void }) {
  const atMax = period >= max;
  return (
    <View testID="period-select" style={{ flexDirection: "row", alignItems: "center", gap: space[1] }}>
      <IconButton icon="chevron-back" accessibilityLabel="Mes anterior" testID="period-prev" onPress={() => onChange(shiftPeriod(period, -1))} />
      <Text testID="period-label" style={[type.label, { color: color.text.primary, minWidth: 128, textAlign: "center" }]}>{periodLabel(period, true)}</Text>
      {atMax ? (
        <View style={{ width: layout.minTouch }} />
      ) : (
        <IconButton icon="chevron-forward" accessibilityLabel="Mes siguiente" testID="period-next" onPress={() => onChange(shiftPeriod(period, 1))} />
      )}
    </View>
  );
}

export default function CompanyHome() {
  const router = useRouter();
  const { me } = useApp();
  const { width } = useWindowDimensions();
  const isMobile = width < layout.breakpointMobile;
  const kpiCols = width >= 1100 ? 4 : isMobile ? 1 : 2;

  const orgId = me?.orgs?.[0]?.orgId ?? "";
  const myRole: Role = highestRoleInOrg(me, orgId);
  const isSupervisorView = myRole === "SUPERVISOR";

  const maxPeriod = useMemo(() => currentPeriod(), []);
  const [period, setPeriod] = useState(maxPeriod);

  const [summary, setSummary] = useState<BillingSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState(false);

  const [boards, setBoards] = useState<BoardLite[]>([]);
  const [boardsLoading, setBoardsLoading] = useState(true);
  const [boardsError, setBoardsError] = useState(false);

  const loadSummary = useCallback(async () => {
    if (!orgId) return;
    setSummaryLoading(true);
    setSummaryError(false);
    try {
      const s = await apiAuth(`/billing/stats/summary?orgId=${orgId}&period=${period}`, "GET");
      setSummary(s as BillingSummary);
    } catch (e: any) {
      console.warn("[CompanyHome] falló billing/stats/summary", e?.status ?? "", e?.message ?? e);
      setSummaryError(true);
    } finally {
      setSummaryLoading(false);
    }
  }, [orgId, period]);

  const loadBoards = useCallback(async () => {
    if (!orgId) return;
    setBoardsLoading(true);
    setBoardsError(false);
    try {
      const raw: any = await apiAuth(`/board/boards?orgId=${orgId}&size=100`, "GET");
      const list: any[] = Array.isArray(raw) ? raw : raw?.content ?? [];
      // Un SUPERVISOR solo ve sus condominios; ADMINISTRADOR/SUPERADMIN, toda la empresa.
      setBoards(list
        .filter((b) => b.status === "ACTIVE")
        .filter((b) => !isSupervisorView || b.supervisorUserId === me?.id)
        .map((b) => ({ id: String(b.id), orgId: b.orgId, name: b.name, supervisorName: b.supervisorName ?? null })));
    } catch (e: any) {
      console.warn("[CompanyHome] falló board/boards", e?.status ?? "", e?.message ?? e);
      setBoardsError(true);
    } finally {
      setBoardsLoading(false);
    }
  }, [orgId, isSupervisorView, me?.id]);

  useEffect(() => { loadSummary(); }, [loadSummary]);
  useEffect(() => { loadBoards(); }, [loadBoards]);

  const rows = useMemo(() => joinBoards(boards, summary?.byBoard), [boards, summary]);
  const reconcileTarget = useMemo(() => boardToReconcile(rows), [rows]);

  const openBilling = (b: { id: string; orgId?: string; name: string }, tab?: "reconciliation") =>
    router.push({ pathname: "/(company)/board-billing", params: { boardId: b.id, orgId: b.orgId ?? orgId, boardName: b.name, ...(tab ? { tab } : {}) } });
  const goReconcile = () => (reconcileTarget ? openBilling(reconcileTarget, "reconciliation") : router.push("/(company)/boards"));

  /* ---------- Fila 1: KPIs ---------- */
  const delta = summary ? collectedDelta(summary) : null;
  const prevMonth = periodMonth(shiftPeriod(period, -1));
  const pendingCount = summary?.pendingReconciliation?.count ?? 0;
  const highDelinquency = isDelinquencyHigh(summary?.delinquencyRate);

  const kpis = [
    <KpiCard key="collected" testID="kpi-collected" label="Recaudado" tone="success" icon="cash-outline" loading={summaryLoading}
      value={formatMoney(summary?.collected, { decimals: 0 })}
      caption={delta === null ? `Pagos conciliados en ${periodMonth(period)}` : (
        <Text style={[type.caption, { color: delta >= 0 ? color.feedback.success.fg : color.feedback.error.fg }]}>
          {`${delta >= 0 ? "▲" : "▼"} ${Math.abs(delta)} % vs. ${prevMonth}`}
        </Text>
      )} />,
    <KpiCard key="outstanding" testID="kpi-outstanding" label="Por cobrar" tone="info" icon="time-outline" loading={summaryLoading}
      value={formatMoney(summary?.outstanding, { decimals: 0 })}
      caption={`${summary?.unitsWithBalance ?? 0} ${summary?.unitsWithBalance === 1 ? "unidad" : "unidades"} con saldo`} />,
    <KpiCard key="delinquency" testID="kpi-delinquency" label="Morosidad" tone={highDelinquency ? "error" : "neutral"} icon="alert-circle-outline"
      loading={summaryLoading} value={formatPercent(summary?.delinquencyRate)}
      caption={highDelinquency ? (
        <Text testID="kpi-delinquency-caption" style={[type.caption, { color: color.feedback.error.fg }]}>● Arriba de 15 %</Text>
      ) : "Saldo vencido sobre lo cargado"} />,
    <KpiCard key="pending" testID="kpi-pending-reconciliation" label="Pagos por conciliar" tone="info" icon="checkmark-done-outline"
      loading={summaryLoading} value={String(pendingCount)} onPress={summaryLoading ? undefined : goReconcile}
      caption={<Text style={[type.caption, { color: color.text.link }]}>{`${formatMoney(summary?.pendingReconciliation?.amount, { decimals: 0 })} · Revisar ›`}</Text>} />,
  ];
  const kpiRows: React.ReactNode[][] = [];
  for (let i = 0; i < kpis.length; i += kpiCols) kpiRows.push(kpis.slice(i, i + kpiCols));

  /* ---------- Fila 2 ---------- */
  const todayCard = (
    <Card title="Pendientes de hoy" testID="today-pending" style={{ flex: 1 }}>
      {summaryLoading ? <LoadingState variant="list" rows={1} /> : summaryError ? (
        <ErrorState compact message="No pudimos cargar los pendientes." onRetry={loadSummary} />
      ) : pendingCount > 0 ? (
        <View testID="today-pending-reconciliation" style={{ flexDirection: "row", alignItems: "center", gap: space[3], minHeight: 56 }}>
          <View style={{ width: 36, height: 36, borderRadius: radius.md, backgroundColor: color.feedback.warning.bg, alignItems: "center", justifyContent: "center" }}>
            <Text style={[type.bodyStrong, { color: color.feedback.warning.fg }]}>{pendingCount}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[type.bodyStrong, { color: color.text.primary }]}>Pagos por conciliar</Text>
            <Text style={[type.caption, { color: color.text.muted }]}>{`${formatMoney(summary?.pendingReconciliation?.amount)} por revisar`}</Text>
          </View>
          <Button label="Revisar" variant="ghost" onPress={goReconcile} testID="today-pending-review" />
        </View>
      ) : (
        <View testID="today-pending-empty" style={{ flexDirection: "row", alignItems: "center", gap: space[3], minHeight: 56 }}>
          <Ionicons name="checkmark-done" size={22} color={color.feedback.success.fg} />
          <Text style={[type.body, { color: color.text.secondary, flexShrink: 1 }]}>Todo al día. No hay pendientes para hoy.</Text>
        </View>
      )}
    </Card>
  );

  const boardLink = (r: BoardRowVm) => (
    <Pressable accessibilityRole="link" onPress={() => openBilling(r)} testID={`boards-table-link-${r.id}`}
      style={(s: any) => [{ minHeight: layout.minTouch, justifyContent: "center" }, webFocus(!!s.focused)]}>
      <Text numberOfLines={1} style={[type.bodyStrong, { color: color.text.link }]}>{r.name}</Text>
    </Pressable>
  );

  const boardsCard = (
    <Card title="Condominios" padding="none" testID="boards-card" style={{ flex: isMobile ? undefined : 1.6 }}
      action={{ label: "Ver todos", onPress: () => router.push("/(company)/boards"), testID: "boards-see-all" }}>
      {boardsLoading ? <View style={{ padding: space[4] }}><LoadingState variant="list" rows={3} /></View> : boardsError ? (
        <ErrorState compact message="No pudimos cargar tus condominios." onRetry={loadBoards} />
      ) : rows.length === 0 ? (
        <EmptyState compact testID="boards-empty" icon="business-outline" title="Aún no tienes condominios"
          description="Da de alta tu primer condominio para empezar a cobrar."
          action={{ label: "Crear condominio", onPress: () => router.push("/(company)/boards") }} />
      ) : (
        <DataTable<BoardRowVm>
          testID="boards-table"
          accessibilityLabel="Condominios y su cobranza"
          rows={rows}
          rowKey={(r) => r.id}
          columns={[
            { key: "name", header: "Condominio", flex: 2, render: boardLink },
            { key: "units", header: "Unidades", align: "right", render: (r) => String(r.units) },
            { key: "collection", header: "Cobranza", flex: 2, render: (r) => <CollectionBar value={r.collectionRate} name={r.name} /> },
            { key: "delinquent", header: "Con adeudo", align: "right", render: (r) => r.delinquentHigh
              ? <Badge tone="error" size="sm" label={String(r.delinquentUnits)} />
              : String(r.delinquentUnits) },
            { key: "supervisor", header: "Supervisor", flex: 1.5, render: (r) => (
              <Text numberOfLines={1} style={[type.body, { color: r.supervisor ? color.text.primary : color.text.muted }]}>{r.supervisor ?? "Sin asignar"}</Text>
            ) },
          ]}
          mobileRow={(r) => ({
            title: r.name,
            subtitle: `${r.units} ${r.units === 1 ? "unidad" : "unidades"} · ${r.delinquentUnits} con adeudo`,
            trailing: <Text style={[type.bodyStrong, { color: color.text.primary, fontVariant: ["tabular-nums"] }]}>{`${Math.round(r.collectionRate)} %`}</Text>,
            onPress: () => openBilling(r),
          })}
        />
      )}
    </Card>
  );

  const nBoards = rows.length;
  return (
    <Screen testID="company-home">
      <Head><title>Panel general · condomina</title></Head>
      {/* S3-SEC-02: aviso de cambios recientes de CLABE/titular */}
      <PaymentInfoChangesBanner orgId={orgId} />
      <PageHeader
        title={isSupervisorView ? "Panel de supervisión" : "Panel general"}
        subtitle={`Cobranza de ${periodLabel(period)}${boardsLoading ? "" : ` · ${nBoards} ${nBoards === 1 ? "condominio" : "condominios"}`}`}
        actions={<PeriodSelect period={period} max={maxPeriod} onChange={setPeriod} />}
      />

      <View testID="kpi-row" style={{ gap: space[4], marginBottom: space[6] }}>
        {summaryError ? (
          <Card testID="kpi-error"><ErrorState compact message="No pudimos cargar la cobranza." onRetry={loadSummary} /></Card>
        ) : kpiRows.map((r, i) => (
          <View key={i} style={{ flexDirection: "row", gap: space[4] }}>{r}</View>
        ))}
      </View>

      <View style={{ flexDirection: isMobile ? "column" : "row", gap: space[4], alignItems: isMobile ? "stretch" : "flex-start" }}>
        {todayCard}
        {boardsCard}
      </View>
    </Screen>
  );
}
