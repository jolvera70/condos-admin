// app/(condomino)/mis-pagos.tsx
// S3-06 (D-4 + D-6): estado de cuenta claro y en español, con el resumen de S3-05 (`summary`, nunca calculado
// a partir de la lista) y la unidad seleccionada en el shell. Fechas en CDMX y enums traducidos en @/theme.
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Platform, Text, useWindowDimensions, View } from "react-native";
import Head from "expo-router/head";
import { BASE, apiAuth } from "../../lib/api";
import { openFile } from "../../lib/files";
import { rejectionText } from "../../lib/billingStats";
import { pickSelectedUnit, useMyUnits, useSelectedUnitStore } from "../../lib/condomino";
import { useApp } from "../../lib/store";
import type { AccountStatement, ChargeDto, PaymentDto } from "../../lib/types/api";
import {
  Badge, Button, Card, ChargeStatusBadge, EmptyState, ErrorState, ListRow, LoadingState, MoneyText, PageHeader,
  ProgressBar, ReconciliationBadge, Screen, Skeleton, Tabs, color, formatDate, formatMoney, layout,
  paymentMethodLabel, space, toNumber, type, useToast,
} from "@/theme";

const PAGE_SIZE = 50;
type Tab = "charges" | "payments";

const methodIcon: Record<string, any> = {
  TRANSFER: "swap-horizontal-outline",
  CASH: "cash-outline",
  CARD: "card-outline",
  DEPOSIT: "business-outline",
};

const isOverdue = (c: ChargeDto, now: number) =>
  c.status === "OVERDUE" || ((c.status === "PENDING" || c.status === "PARTIALLY_PAID") && !!c.dueDate && new Date(c.dueDate).getTime() < now);

/** Vencidos primero, luego pendientes por fecha ascendente, luego pagados y cancelados por fecha descendente. */
function sortCharges(list: ChargeDto[], now: number): ChargeDto[] {
  const rank = (c: ChargeDto) => (isOverdue(c, now) ? 0 : c.status === "PENDING" || c.status === "PARTIALLY_PAID" ? 1 : 2);
  const t = (c: ChargeDto) => (c.dueDate ? new Date(c.dueDate).getTime() : 0);
  return [...list].sort((a, b) => rank(a) - rank(b) || (rank(a) < 2 ? t(a) - t(b) : t(b) - t(a)));
}

function chargeSubtitle(c: ChargeDto, now: number): string {
  if (c.status === "CANCELLED") return "Cancelado por la administración";
  const due = formatDate(c.dueDate);
  const past = isOverdue(c, now) || c.status === "PAID";
  const base = c.dueDate ? `${past ? "Venció" : "Vence"} el ${due}` : "";
  if (c.status === "PARTIALLY_PAID") {
    return `${base}${base ? " · " : ""}Pagaste ${formatMoney(c.paidAmount)} de ${formatMoney(c.amount)}`;
  }
  return base;
}

export default function EstadoDeCuenta() {
  const { token } = useApp();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const isMobile = width < layout.breakpointMobile;
  const { units, loading: unitsLoading, error: unitsError, reload: reloadUnits } = useMyUnits();
  const selectedId = useSelectedUnitStore((s) => s.unitId);
  const unit = pickSelectedUnit(units, selectedId);

  const [tab, setTab] = useState<Tab>("charges");
  const [st, setSt] = useState<AccountStatement | null>(null);
  const [charges, setCharges] = useState<ChargeDto[]>([]);
  const [payments, setPayments] = useState<PaymentDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const now = Date.now();

  const fetchPage = useCallback(async (chargesPage: number, paymentsPage: number) => {
    if (!unit) return null;
    return (await apiAuth(
      `/billing/account-statement?orgId=${encodeURIComponent(unit.orgId)}&unitId=${encodeURIComponent(unit.id)}` +
        `&order=desc&chargesSize=${PAGE_SIZE}&paymentsSize=${PAGE_SIZE}&chargesPage=${chargesPage}&paymentsPage=${paymentsPage}`,
      "GET"
    )) as AccountStatement;
  }, [unit?.id, unit?.orgId]);

  const load = useCallback(async () => {
    if (!unit) return;
    setLoading(true);
    setError(false);
    try {
      const data = await fetchPage(0, 0);
      setSt(data);
      setCharges(data?.charges ?? []);
      setPayments(data?.payments ?? []);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [fetchPage, unit?.id]);

  useEffect(() => { if (!unitsLoading) load(); }, [unitsLoading, load]);

  const loadMore = async () => {
    if (!st) return;
    setLoadingMore(true);
    try {
      if (tab === "charges") {
        const next = (st.chargesPage?.page ?? 0) + 1;
        const data = await fetchPage(next, st.paymentsPage?.page ?? 0);
        if (data) { setCharges((c) => [...c, ...data.charges]); setSt({ ...st, chargesPage: data.chargesPage }); }
      } else {
        const next = (st.paymentsPage?.page ?? 0) + 1;
        const data = await fetchPage(st.chargesPage?.page ?? 0, next);
        if (data) { setPayments((p) => [...p, ...data.payments]); setSt({ ...st, paymentsPage: data.paymentsPage }); }
      }
    } catch {
      toast.show("No pudimos cargar más movimientos.", "error");
    } finally {
      setLoadingMore(false);
    }
  };

  // S11-07 (ARQ-71): el comprobante de un pago se abre siempre (por conciliar, conciliado o rechazado), con la
  // descarga autenticada de siempre (lib/files.ts); el servidor solo lo entrega a quien tiene acceso a la unidad.
  const [openingReceipt, setOpeningReceipt] = useState<string | null>(null);
  const viewReceipt = async (p: PaymentDto) => {
    if (!p.receiptFileId) return;
    setOpeningReceipt(p.id);
    try {
      await openFile(p.receiptFileId, token);
    } catch (e: any) {
      console.warn("[MisPagos] falló abrir comprobante", e?.message ?? e);
      toast.show("No pudimos abrir el comprobante.", "error");
    } finally {
      setOpeningReceipt(null);
    }
  };

  // El CSV se descarga con fetch + token (no se abre ninguna URL con el token en la query).
  const downloadCsv = async () => {
    if (!unit) return;
    setDownloading(true);
    try {
      const url = `${BASE}/billing/account-statement/export/csv?orgId=${encodeURIComponent(unit.orgId)}&unitId=${encodeURIComponent(unit.id)}`;
      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error(String(res.status));
      const fileName = `estado-cuenta-${unit.identifier.replace(/[^A-Za-z0-9_-]+/g, "-")}.csv`;
      if (Platform.OS === "web") {
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(blobUrl);
      } else {
        const text = await res.text();
        const fileUri = FileSystem.cacheDirectory + fileName;
        await FileSystem.writeAsStringAsync(fileUri, text, { encoding: FileSystem.EncodingType.UTF8 });
        if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(fileUri);
      }
    } catch {
      toast.show("No pudimos descargar el estado de cuenta.", "error");
    } finally {
      setDownloading(false);
    }
  };

  const sortedCharges = useMemo(() => sortCharges(charges, now), [charges]); // eslint-disable-line react-hooks/exhaustive-deps
  const sortedPayments = useMemo(
    () => [...payments].sort((a, b) => new Date(b.reportedAt ?? b.createdAt ?? 0).getTime() - new Date(a.reportedAt ?? a.createdAt ?? 0).getTime()),
    [payments]
  );

  const s = st?.summary;
  const balance = toNumber(s?.balance);
  const overdueCount = s?.overdueCount ?? 0;

  const header = (
    <>
    <Head><title>Estado de cuenta · condomina</title></Head>
    <PageHeader
      title="Estado de cuenta"
      subtitle={unit ? unit.identifier : undefined}
      actions={unit && !isMobile ? (
        <Button testID="statement-csv" label="Descargar (CSV)" icon="download-outline" variant="secondary"
          onPress={downloadCsv} loading={downloading} loadingLabel="Descargando…" />
      ) : undefined}
    />
    </>
  );

  if (unitsLoading || (loading && !error && !!unit)) {
    return (
      <Screen maxWidth={layout.readingMaxWidth}>
        {header}
        <Card padding="lg" testID="statement-loading">
          <Skeleton width={120} height={14} />
          <Skeleton width={200} height={40} />
          <View style={{ flexDirection: "row", gap: space[4] }}><Skeleton width={90} /><Skeleton width={90} /><Skeleton width={90} /></View>
        </Card>
        <View style={{ height: space[6] }} />
        <Card padding="none"><LoadingState rows={3} /></Card>
      </Screen>
    );
  }

  if (unitsError || !unit) {
    return (
      <Screen maxWidth={layout.readingMaxWidth}>
        {header}
        <Card>
          {unitsError ? (
            <ErrorState message="No pudimos cargar tu estado de cuenta." onRetry={reloadUnits} />
          ) : (
            <EmptyState icon="home-outline" title="Todavía no tienes una unidad asignada"
              description="Pide a la administración de tu condominio que te vincule a tu unidad." />
          )}
        </Card>
      </Screen>
    );
  }

  if (error || !st) {
    return (
      <Screen maxWidth={layout.readingMaxWidth}>
        {header}
        <Card><ErrorState message="No pudimos cargar tu estado de cuenta." onRetry={load} /></Card>
      </Screen>
    );
  }

  const chargesTotal = st.chargesPage?.totalElements ?? charges.length;
  const paymentsTotal = st.paymentsPage?.totalElements ?? payments.length;
  const hasMore = tab === "charges"
    ? (st.chargesPage ? st.chargesPage.page + 1 < st.chargesPage.totalPages : false)
    : (st.paymentsPage ? st.paymentsPage.page + 1 < st.paymentsPage.totalPages : false);

  return (
    <Screen maxWidth={layout.readingMaxWidth}>
      {header}
      {isMobile && (
        <View style={{ marginTop: -space[3], marginBottom: space[4] }}>
          <Button testID="statement-csv" label="Descargar (CSV)" icon="download-outline" variant="secondary"
            onPress={downloadCsv} loading={downloading} loadingLabel="Descargando…" fullWidth />
        </View>
      )}

      <Card padding="lg">
        <Text style={[type.label, { color: color.text.secondary }]}>Saldo pendiente</Text>
        <Text testID="statement-balance" style={[type.amountLg, { color: color.text.primary }]}>{formatMoney(balance)}</Text>
        {overdueCount > 0 ? (
          <Badge testID="statement-overdue-badge" tone="error" icon="alert-circle"
            label={`${overdueCount} ${overdueCount === 1 ? "cargo vencido" : "cargos vencidos"} · ${formatMoney(s?.overdue)}`} />
        ) : balance === 0 ? (
          <Badge tone="success" icon="checkmark-circle" label="Estás al día" />
        ) : null}
        <View style={{ flexDirection: "row", gap: isMobile ? space[3] : space[4], borderTopWidth: 1, borderTopColor: color.border.subtle, paddingTop: space[3], marginTop: space[1] }}>
          {[
            { label: "Cargado", value: s?.totalCharged, id: "statement-charged" },
            { label: "Pagado", value: s?.totalPaid, id: "statement-paid" },
            { label: "Saldo a favor", value: s?.creditBalance, id: "statement-credit" },
          ].map((k) => (
            <View key={k.id} style={{ flex: 1, minWidth: 0 }}>
              <Text style={[type.caption, { color: color.text.muted }]}>{k.label}</Text>
              <Text testID={k.id} style={[type.amount, { color: color.text.primary }]}>{formatMoney(k.value)}</Text>
            </View>
          ))}
        </View>
      </Card>

      <View style={{ height: space[6] }} />
      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        items={[
          { value: "charges", label: "Cargos", count: chargesTotal, testID: "statement-tab-charges" },
          { value: "payments", label: "Pagos", count: paymentsTotal, testID: "statement-tab-payments" },
        ]}
      />
      <Card padding="none" style={{ borderTopLeftRadius: 0, borderTopRightRadius: 0, borderTopWidth: 0 }}>
        {tab === "charges" ? (
          sortedCharges.length === 0 ? (
            <EmptyState icon="document-text-outline" title="Aún no tienes cargos"
              description="Cuando la administración genere tus cuotas, aquí verás cada cargo, su fecha de vencimiento y tus pagos." />
          ) : (
            sortedCharges.map((c, i) => {
              const cancelled = c.status === "CANCELLED";
              const partial = c.status === "PARTIALLY_PAID";
              const pct = partial && toNumber(c.amount) > 0 ? (toNumber(c.paidAmount) / toNumber(c.amount)) * 100 : 0;
              return (
                <ListRow
                  key={c.id}
                  testID="statement-row"
                  last={i === sortedCharges.length - 1}
                  title={c.concept}
                  titleLines={isMobile ? 2 : 1}
                  muted={cancelled}
                  subtitle={chargeSubtitle(c, now)}
                  footer={partial ? <View style={{ marginTop: space[1] }}><ProgressBar value={pct} label={`Pagado ${Math.round(pct)} %`} /></View> : undefined}
                  trailing={<MoneyText amount={c.amount} strike={cancelled} tone={cancelled ? "muted" : "default"} />}
                  trailingSub={<ChargeStatusBadge status={isOverdue(c, now) ? "OVERDUE" : c.status} />}
                />
              );
            })
          )
        ) : sortedPayments.length === 0 ? (
          <EmptyState icon="receipt-outline" title="Aún no hay pagos registrados"
            description="Cuando la administración registre o confirme un pago, aparecerá aquí." />
        ) : (
          sortedPayments.map((p, i) => (
            <ListRow
              key={p.id}
              testID="statement-row"
              last={i === sortedPayments.length - 1}
              leadingIcon={methodIcon[String(p.method)] ?? "wallet-outline"}
              title={paymentMethodLabel(p.method)}
              subtitle={`Reportado el ${formatDate(p.reportedAt ?? p.createdAt)}`}
              trailing={<MoneyText amount={p.amount} />}
              trailingSub={<ReconciliationBadge status={p.reconciliationStatus} />}
              footer={rejectionText(p) || p.receiptFileId ? (
                <View style={{ gap: space[1], marginTop: space[1], alignItems: "flex-start" }}>
                  {rejectionText(p) ? (
                    // S6-02 (ARQ-40): motivo del rechazo como texto plano (Text de RN no interpreta HTML).
                    <Text testID="payment-rejection-reason" style={[type.caption, { color: color.text.secondary }]}>
                      {rejectionText(p)}
                    </Text>
                  ) : null}
                  {p.receiptFileId ? (
                    <Button testID={`payment-receipt-${p.id}`} label="Ver comprobante" variant="ghost" icon="document-attach-outline"
                      loading={openingReceipt === p.id} loadingLabel="Abriendo…" onPress={() => viewReceipt(p)} />
                  ) : null}
                </View>
              ) : undefined}
            />
          ))
        )}
      </Card>
      {hasMore && (
        <View style={{ marginTop: space[4], alignItems: "center" }}>
          <Button testID="statement-load-more" label="Cargar más" variant="secondary" onPress={loadMore} loading={loadingMore} />
        </View>
      )}
    </Screen>
  );
}
