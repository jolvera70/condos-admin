// components/expenses/ExpensesView.tsx — UI-PERSONAL V-3 (ui-op-cond.md): Egresos de un condominio, una sola vista
// para el operativo y el administrador / supervisor (`mode`). Periodo del servidor (`period`, mes de CDMX), búsqueda
// y categoría locales, KPIs del mes, alta en Dialog y cancelación con confirmación (solo admin, sin recargar la lista).
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { Text, View } from "react-native";
import {
  Banner, Button, Card, DataTable, Dialog, EmptyState, ErrorState, KpiCard, LoadingState, MoneyText, PageHeader, Select,
  StatusBadge, Tabs, color, expenseCategoryLabel, expenseStatus, formatDate, formatMoney, paymentMethodLabel, space, type,
  useToast, FilterBar,
} from "@/theme";
import { ExpenseFormDialog } from "./ExpenseFormDialog";
import { BoardForbidden } from "../boards/useBoardScope";
import { RowMenu, useRowMenu } from "../boards/RowMenu";
import type { ViewHeader } from "../boards/ScopedScreen";
import { FileLink } from "../files/FileLink";
import { apiAuth } from "../../lib/api";
import { openUploadedFile } from "../../lib/attachments";
import { currentPeriod, periodLabel } from "../../lib/billingStats";
import { normalize } from "../../lib/boards";
import { EXPENSE_CATEGORIES, ExpenseLite, expenseKpis, matchesExpense, periodOptions } from "../../lib/expenses";
import { permsFor, type StaffMode } from "../../lib/staffPermissions";
import { useApp } from "../../lib/store";
import { useSource } from "../../lib/useSource";

type Expense = ExpenseLite & { id: string; method?: string; receiptFileId?: string | null; receiptFileName?: string | null };
type Tab = "active" | "cancelled";
const SIZE = 200;

export function ExpensesView({ orgId, boardId, boardName, mode, canUseFiles, header }: {
  orgId: string; boardId: string; boardName: string; mode: StaffMode; canUseFiles: boolean; header: ViewHeader;
}) {
  const perms = permsFor(mode);
  const toast = useToast();
  const router = useRouter();
  const { token } = useApp();
  const params = useLocalSearchParams<{ tab?: string }>();
  const tab: Tab = perms.seeCancelledExpenses && params.tab === "cancelled" ? "cancelled" : "active";

  const [period, setPeriod] = useState(() => currentPeriod());
  const [query, setQuery] = useState("");
  const [term, setTerm] = useState("");
  React.useEffect(() => { const t = setTimeout(() => setTerm(normalize(query)), 200); return () => clearTimeout(t); }, [query]);
  const [category, setCategory] = useState("");

  const src = useSource<{ list: Expense[]; total: number }>(boardId ? `${boardId}:${period}:${mode}` : null, async () => {
    const qs = new URLSearchParams({ orgId, period, includeCancelled: String(perms.seeCancelledExpenses), size: String(SIZE), sortBy: "expenseDate", dir: "DESC" });
    const raw: any = await apiAuth(`/billing/boards/${encodeURIComponent(boardId)}/expenses?${qs.toString()}`, "GET");
    const list: Expense[] = (Array.isArray(raw) ? raw : raw?.content ?? []).map((e: any) => ({ ...e, id: String(e.id) }));
    return { list, total: Number(raw?.totalElements ?? list.length) };
  }, "expenses");
  const [local, setLocal] = useState<Record<string, string>>({}); // estado cambiado sin recargar (cancelados)
  React.useEffect(() => setLocal({}), [src.data]);
  const all = useMemo(() => (src.data?.list ?? []).map((e) => (local[e.id] ? { ...e, status: local[e.id] } : e)), [src.data, local]);

  const kpis = expenseKpis(all);
  const counts = { active: all.filter((e) => e.status !== "CANCELLED").length, cancelled: all.filter((e) => e.status === "CANCELLED").length };
  const rows = all.filter((e) => (tab === "cancelled" ? e.status === "CANCELLED" : e.status !== "CANCELLED"))
    .filter((e) => !category || e.category === category).filter((e) => matchesExpense(e, term, normalize));
  const month = periodLabel(period);

  const [creating, setCreating] = useState(false);
  const [cancelling, setCancelling] = useState<Expense | null>(null);
  const [busy, setBusy] = useState(false);
  const menu = useRowMenu<Expense>();

  const confirmCancel = async () => {
    if (!cancelling || busy) return;
    setBusy(true);
    try {
      await apiAuth(`/billing/expenses/${encodeURIComponent(cancelling.id)}/cancel`, "PATCH");
      setLocal((l) => ({ ...l, [cancelling.id]: "CANCELLED" }));
      setCancelling(null);
      toast.show("Egreso cancelado");
    } catch (e: any) {
      console.warn("[ExpensesView] falló cancelar", e?.status ?? "");
      toast.show(e?.status === 403 ? "No tienes permiso para hacer este cambio." : "No pudimos cancelar el egreso. Inténtalo de nuevo.", "error");
    } finally {
      setBusy(false);
    }
  };

  const openReceipt = async (e: Expense) => {
    try { await openUploadedFile(String(e.receiptFileId), token); } catch (err: any) {
      console.warn("[ExpensesView] no se pudo abrir el comprobante", err?.status ?? "");
      toast.show("No pudimos abrir el archivo.", "error");
    }
  };
  const menuItems = (e: Expense) => [
    ...(e.receiptFileId && canUseFiles ? [{ label: "Ver comprobante", icon: "document-attach-outline" as const, testID: `expense-receipt-${e.id}`, onPress: () => openReceipt(e) }] : []),
    ...(perms.cancelExpense && e.status !== "CANCELLED" ? [{ label: "Cancelar egreso", icon: "close-circle-outline" as const, tone: "danger" as const, testID: `expense-cancel-${e.id}`, onPress: () => setCancelling(e) }] : []),
  ];

  const createBtn = perms.createExpense
    ? <Button testID="expense-create" label="Registrar egreso" icon="add" onPress={() => setCreating(true)} accessibilityLabel="Registrar egreso" /> : null;

  const body = () => {
    if (src.error === "forbidden" && mode === "admin") return <BoardForbidden />;
    if (src.error && !src.data) return <Card><ErrorState testID="expenses-error" message="No pudimos cargar los egresos." onRetry={src.reload} /></Card>;
    return (
      <View style={{ gap: space[4] }}>
        {mode === "operativo" && !canUseFiles ? (
          <Banner testID="op-files-scope-banner" tone="info" message={`En ${boardName} no tienes tareas asignadas: puedes registrar, pero no adjuntar ni abrir archivos.`} />
        ) : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[4] }}>
          <KpiCard testID="expenses-kpi-total" label={`Egresos de ${month}`} icon="wallet-outline" value={formatMoney(kpis.total)} loading={!src.data} />
          <KpiCard testID="expenses-kpi-count" label="Registros" icon="receipt-outline" value={String(kpis.count)} loading={!src.data} />
          <KpiCard testID="expenses-kpi-top" label="Mayor categoría" icon="pie-chart-outline" loading={!src.data}
            value={kpis.topCategory ? kpis.topCategory : "—"} caption={kpis.topCategory ? formatMoney(kpis.topAmount) : undefined} />
        </View>
        <FilterBar search={{ value: query, onChange: setQuery, label: "Buscar egreso", placeholder: "Buscar por concepto o proveedor", testID: "expenses-search" }}>
          <Select label="Mes" testID="expenses-period" value={period} onChange={setPeriod} options={periodOptions()} />
          <Select label="Categoría" testID="expenses-category" value={category} onChange={setCategory}
            options={[{ value: "", label: "Todas las categorías" }, ...EXPENSE_CATEGORIES.map((c) => ({ value: c, label: expenseCategoryLabel(c) }))]} />
        </FilterBar>
        {perms.seeCancelledExpenses && (counts.cancelled > 0 || tab === "cancelled") ? (
          <Tabs<Tab> value={tab} onChange={(v) => router.setParams({ tab: v } as any)} items={[
            { value: "active", label: "Vigentes", count: counts.active, testID: "expenses-tab-active" },
            { value: "cancelled", label: "Cancelados", count: counts.cancelled, testID: "expenses-tab-cancelled" },
          ]} />
        ) : null}
        <Card padding="none">
          {!src.data ? <LoadingState testID="expenses-loading" rows={5} /> : all.length === 0 ? (
            <EmptyState testID="expenses-empty" icon="wallet-outline" title={`No hay egresos en ${month}`}
              description="Registra aquí lo que se paga a proveedores y servicios."
              action={perms.createExpense ? { label: "Registrar egreso", onPress: () => setCreating(true) } : undefined} />
          ) : rows.length === 0 ? (
            <EmptyState testID="expenses-empty-filter" compact icon="search-outline"
              title={query ? `Nada coincide con “${query.trim()}”.` : "Nada coincide con estos filtros."}
              action={{ label: query ? "Limpiar búsqueda" : "Limpiar filtros", onPress: () => { setQuery(""); setCategory(""); } }} />
          ) : (
            <DataTable testID="expenses-table" accessibilityLabel="Egresos" rows={rows} rowKey={(e) => e.id}
              columns={[
                { key: "date", header: "Fecha", flex: 1, render: (e) => <Text style={[type.body, { color: color.text.primary }]}>{formatDate(e.expenseDate)}</Text> },
                { key: "concept", header: "Concepto", flex: 2.2, render: (e) => (
                  <View style={{ minWidth: 0, gap: 2 }}>
                    <Text numberOfLines={1} style={[type.bodyStrong, { color: color.text.primary }]}>{e.concept || "Sin concepto"}</Text>
                    {e.providerName ? <Text numberOfLines={1} style={[type.caption, { color: color.text.muted }]}>{e.providerName}</Text> : null}
                  </View>
                ) },
                { key: "category", header: "Categoría", flex: 1.2, render: (e) => <Text style={[type.body, { color: color.text.secondary }]}>{expenseCategoryLabel(e.category)}</Text> },
                { key: "method", header: "Forma de pago", flex: 1.2, render: (e) => <Text style={[type.body, { color: color.text.secondary }]}>{paymentMethodLabel(e.method)}</Text> },
                { key: "amount", header: "Monto", flex: 1.1, align: "right", render: (e) => <MoneyText amount={e.amount} strike={e.status === "CANCELLED"} tone={e.status === "CANCELLED" ? "muted" : "default"} /> },
                { key: "receipt", header: "Comprobante", flex: 1.4, render: (e) => e.receiptFileId
                  ? <FileLink testID={`expense-file-${e.id}`} fileId={String(e.receiptFileId)} fileName={e.receiptFileName} fallbackLabel="Comprobante" canOpen={canUseFiles} />
                  : <Text style={[type.body, { color: color.text.muted }]}>—</Text> },
                ...(perms.cancelExpense ? [{ key: "action", header: "Acción", flex: 1.1, align: "right" as const, render: (e: Expense) => e.status === "CANCELLED"
                  ? <StatusBadge status={e.status} map={expenseStatus} size="sm" />
                  : <Button testID={`expense-cancel-${e.id}`} label="Cancelar" variant="secondary" accessibilityLabel={`Cancelar ${e.concept ?? "egreso"}`} onPress={() => setCancelling(e)} /> }] : []),
              ]}
              mobileRow={(e) => ({
                title: e.concept || "Sin concepto",
                subtitle: `${expenseCategoryLabel(e.category)} · ${formatDate(e.expenseDate)}`,
                trailing: <MoneyText amount={e.amount} strike={e.status === "CANCELLED"} tone={e.status === "CANCELLED" ? "muted" : "default"} />,
                trailingSub: e.status === "CANCELLED" ? <StatusBadge status={e.status} map={expenseStatus} size="sm" /> : undefined,
                onPress: menuItems(e).length ? () => menu.open(e.id, e, menuItems(e).length) : undefined,
              })} />
          )}
          {src.data && src.data.total > SIZE ? (
            <Text style={[type.caption, { color: color.text.muted, padding: space[4] }]}>Se muestran los 200 egresos más recientes del mes.</Text>
          ) : null}
        </Card>
      </View>
    );
  };

  return (
    <>
      <PageHeader title="Egresos" subtitle={`Pagos a proveedores y servicios de ${boardName}.`} breadcrumb={header.breadcrumb}
        actions={<>{header.actionsLeft}{createBtn}</>} />
      {body()}
      <RowMenu menu={menu} testID="expense-menu" items={menuItems} title={(e) => e.concept || "Egreso"} subtitle={(e) => formatMoney(e.amount)} />
      <ExpenseFormDialog visible={creating} orgId={orgId} boardId={boardId} canUseFiles={canUseFiles} onClose={() => setCreating(false)}
        onSaved={(date) => {
          setCreating(false);
          toast.show("Egreso registrado");
          const p = date.slice(0, 7);
          if (p !== period) setPeriod(p); else src.reload();
        }} />
      <Dialog visible={!!cancelling} destructive testID="expense-cancel-dialog" title={`¿Cancelar el egreso “${cancelling?.concept ?? ""}”?`}
        onClose={() => setCancelling(null)}
        primary={{ label: "Cancelar egreso", onPress: confirmCancel, loading: busy, testID: "expense-cancel-confirm" }}
        secondary={{ label: "Volver", onPress: () => setCancelling(null) }}>
        {cancelling ? `${formatMoney(cancelling.amount)} del ${formatDate(cancelling.expenseDate)}. Dejará de contar en los totales y en Reportes. Esta acción no se puede deshacer.` : ""}
      </Dialog>
    </>
  );
}
