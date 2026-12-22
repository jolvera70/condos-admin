// app/(operator)/pagos.tsx — UI-PERSONAL OP-3 (ui-op-cond.md): registrar en ventanilla lo que paga un condómino; la
// administración lo confirma. Corrige los cargos que no aparecían (vencidos y parciales: se pide cada estado abierto
// por separado, OC-REV-01) y el monto sugerido (suma SALDOS, no montos). Recordatorio con confirmación, CSV con downloadAuthed y
// comprobante con AttachmentField (S9-07). Condominio del selector compartido del operativo (OC-5).
import Head from "expo-router/head";
import React, { useEffect, useMemo, useState } from "react";
import { Text, useWindowDimensions, View } from "react-native";
import {
  Banner, Button, Card, ChargeStatusBadge, Checkbox, Dialog, EmptyState, ErrorState, ListRow, LoadingState, MoneyText,
  PageHeader, ReconciliationBadge, Screen, Select, Skeleton, TextField, color, formatDate, formatMoney, layout,
  paymentMethodLabel, space, timeAgo, type, useToast,
} from "@/theme";
import { AttachmentField, type AttachmentValue } from "../../components/files/AttachmentField";
import { FilesScopeBanner, NO_TASKS_FILES, useBoardScope } from "../../components/boards/useBoardScope";
import { apiAuth } from "../../lib/api";
import { ChargeLite, OPEN_CHARGE_STATUSES, chargeBalance, naturalCompare, openCharges, parseMoneyInput, sumBalances } from "../../lib/charges";
import { downloadAuthed } from "../../lib/download";
import { useSource } from "../../lib/useSource";

type Unit = { id: string; identifier: string; status?: string };
type Charge = ChargeLite & { concept: string };
type Pending = { id: string; unitId?: string; amount?: unknown; method?: string; reconciliationStatus?: string; reportedAt?: string };

const METHODS = [
  { value: "CASH", label: "Efectivo" }, { value: "TRANSFER", label: "Transferencia" },
  { value: "CARD", label: "Tarjeta" }, { value: "OTHER", label: "Otro" },
];
const list = <T,>(raw: any): T[] => (Array.isArray(raw) ? raw : raw?.content ?? []);
const enc = encodeURIComponent;

export default function OperatorPayments() {
  const scope = useBoardScope("operativo");
  const { orgId, boardId, boardName } = scope;
  const toast = useToast();
  const { width } = useWindowDimensions();
  const wide = width >= 1024;

  const unitsSrc = useSource<Unit[]>(boardId ? `units:${boardId}` : null, async () =>
    list<any>(await apiAuth(`/board/boards/${enc(boardId)}/units?includeInactive=true&size=500`, "GET"))
      .map((u) => ({ id: String(u.id), identifier: String(u.identifier ?? ""), status: u.status })), "units");
  const pendingSrc = useSource<Pending[]>(boardId ? `pending:${boardId}` : null, async () =>
    list<Pending>(await apiAuth(`/billing/payments?orgId=${enc(orgId)}&boardId=${enc(boardId)}&reconciliationStatus=PENDING&size=50`, "GET")),
  "payments pending");

  const allUnits = unitsSrc.data ?? [];
  const activeUnits = useMemo(() => allUnits.filter((u) => u.status !== "INACTIVE").sort((a, b) => naturalCompare(a.identifier, b.identifier)), [allUnits]);
  const unitName = (id?: string) => allUnits.find((u) => u.id === id)?.identifier || "Unidad no encontrada";

  const [unitId, setUnitId] = useState("");
  useEffect(() => { setUnitId(""); }, [boardId]);
  const unit = activeUnits.find((u) => u.id === unitId) ?? null;

  // OC-REV-01: GET /billing/charges acepta un solo `status`. Sin status y con size=100 una unidad con más de 100 cargos
  // perdía los saldos recientes; por eso se pide cada estado abierto en paralelo y se unen (sin duplicados por id).
  const chargesSrc = useSource<Charge[]>(unitId ? `charges:${unitId}` : null, async () => {
    const pages = await Promise.all(OPEN_CHARGE_STATUSES.map((st) =>
      apiAuth(`/billing/charges?orgId=${enc(orgId)}&unitId=${enc(unitId)}&status=${st}&size=100&sortBy=dueDate&dir=ASC`, "GET")));
    const byId = new Map<string, Charge>();
    pages.flatMap((raw) => list<any>(raw)).forEach((c) => byId.set(String(c.id), { ...c, id: String(c.id), concept: String(c.concept ?? "Cargo") }));
    return [...byId.values()];
  }, "charges");
  const charges = useMemo(() => openCharges(chargesSrc.data ?? []), [chargesSrc.data]);
  const debt = useMemo(() => sumBalances(charges, charges.map((c) => c.id)), [charges]);

  const [selected, setSelected] = useState<string[]>([]);
  const [amount, setAmount] = useState("");
  const [amountTouched, setAmountTouched] = useState(false);
  const [method, setMethod] = useState("CASH");
  const [receipt, setReceipt] = useState<AttachmentValue>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const resetForm = () => { setSelected([]); setAmount(""); setAmountTouched(false); setMethod("CASH"); setReceipt(null); setFormError(null); };
  useEffect(resetForm, [unitId]);

  const suggested = sumBalances(charges, selected);
  const choose = (ids: string[]) => {
    setSelected(ids);
    const s = sumBalances(charges, ids);
    setAmount(s > 0 ? s.toFixed(2) : "");
  };
  const toggle = (id: string) => choose(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  const amt = parseMoneyInput(amount);
  const amountProblem = !amount.trim() ? "Escribe el monto recibido." : !(amt > 0) ? "Escribe un monto mayor que 0." : null;
  const chargesProblem = selected.length === 0 ? "Elige al menos un cargo." : null;
  const canUseFiles = scope.canUseFiles(boardId);

  const submit = async () => {
    setAmountTouched(true);
    if (!unit || amountProblem || chargesProblem || submitting) return;
    setSubmitting(true);
    setFormError(null);
    try {
      await apiAuth(`/billing/boards/${enc(boardId)}/payments?orgId=${enc(orgId)}`, "POST",
        { unitId: unit.id, chargeIds: selected, amount: amt, method, receiptFileId: receipt?.fileId || undefined });
      toast.show("Pago registrado. La administración lo confirmará.");
      resetForm();
      chargesSrc.reload();
      pendingSrc.reload();
    } catch (e: any) {
      console.warn("[OperatorPayments] falló registrar pago", e?.status ?? "");
      setFormError(e?.status === 403 ? "No tienes permiso para hacer este cambio."
        : e?.status === 400 ? "Revisa los cargos y el monto: el servidor no aceptó el pago." : "No pudimos guardar. Inténtalo de nuevo.");
    } finally {
      setSubmitting(false);
    }
  };

  /* ---------- recordatorio y estado de cuenta ---------- */
  const [reminderOpen, setReminderOpen] = useState(false);
  const [reminderBusy, setReminderBusy] = useState(false);
  const [reminderError, setReminderError] = useState(false);
  const sendReminder = async () => {
    if (!unit || reminderBusy) return;
    setReminderBusy(true);
    setReminderError(false);
    try {
      await apiAuth(`/billing/units/${enc(unit.id)}/payment-reminder?orgId=${enc(orgId)}`, "POST");
      setReminderOpen(false);
      toast.show("Recordatorio enviado");
    } catch (e: any) {
      console.warn("[OperatorPayments] falló recordatorio", e?.status ?? "");
      setReminderError(true);
    } finally {
      setReminderBusy(false);
    }
  };
  const [downloading, setDownloading] = useState(false);
  const downloadStatement = async () => {
    if (!unit) return;
    setDownloading(true);
    try {
      await downloadAuthed(`/billing/account-statement/export/csv?orgId=${enc(orgId)}&unitId=${enc(unit.id)}`, `estado-de-cuenta-${unit.identifier}.csv`);
    } catch (e: any) {
      console.warn("[OperatorPayments] falló estado de cuenta", e?.status ?? "");
      toast.show("No pudimos descargar el estado de cuenta.", "error");
    } finally {
      setDownloading(false);
    }
  };

  /* ---------- tarjetas ---------- */
  const chargesBlock = () => {
    if (!unit) return null;
    if (chargesSrc.error && !chargesSrc.data) {
      return <ErrorState testID="op-payment-charges-error" compact message={`No pudimos cargar los cargos de ${unit.identifier}.`} onRetry={chargesSrc.reload} />;
    }
    if (!chargesSrc.data) return <View style={{ gap: space[3] }}>{[0, 1, 2].map((i) => <Skeleton key={i} width="100%" height={44} />)}</View>;
    if (!charges.length) return <EmptyState testID="op-payment-no-charges" compact icon="checkmark-done-outline" title={`${unit.identifier} no tiene cargos pendientes.`} />;
    return (
      <View testID="op-payment-charges" style={{ gap: space[1] }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text accessibilityRole="header" style={[type.label, { color: color.text.primary }]}>Cargos por cubrir</Text>
          <Button testID="op-payment-select-all" label={selected.length === charges.length ? "Quitar selección" : "Seleccionar todos"} variant="ghost"
            onPress={() => choose(selected.length === charges.length ? [] : charges.map((c) => c.id))} />
        </View>
        {charges.map((c) => {
          const partial = c.status === "PARTIALLY_PAID";
          return (
            <Checkbox key={c.id} testID={`op-payment-charge-${c.id}`} checked={selected.includes(c.id)} onChange={() => toggle(c.id)}
              label={`${c.concept}, saldo ${formatMoney(chargeBalance(c))}`}>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text numberOfLines={2} style={[type.bodyStrong, { color: color.text.primary }]}>{c.concept}</Text>
                <Text style={[type.caption, { color: color.text.muted }]}>
                  {c.dueDate ? `Vence el ${formatDate(c.dueDate)}` : "Sin fecha de vencimiento"}
                  {partial ? ` · Pagado ${formatMoney(c.paidAmount)} de ${formatMoney(c.amount)}` : ""}
                </Text>
                <ChargeStatusBadge status={c.status} size="sm" testID={`op-payment-charge-status-${c.id}`} />
              </View>
              <MoneyText amount={chargeBalance(c)} testID={`op-payment-charge-balance-${c.id}`} />
            </Checkbox>
          );
        })}
        {chargesProblem && amountTouched ? <Text style={[type.caption, { color: color.feedback.error.fg }]}>{chargesProblem}</Text> : null}
      </View>
    );
  };

  const formCard = (
    <Card testID="op-payment-form" title="Registrar pago">
      {unitsSrc.error && !unitsSrc.data ? (
        <ErrorState compact testID="op-payment-units-error" message="No pudimos cargar las unidades." onRetry={unitsSrc.reload} />
      ) : !unitsSrc.data ? <LoadingState variant="fields" rows={2} /> : (
        <View style={{ gap: space[4] }}>
          {formError ? <Banner tone="error" message={formError} testID="op-payment-error" /> : null}
          <View style={{ gap: space[2] }}>
            <Select label="Unidad" required testID="op-payment-unit" value={unitId} onChange={setUnitId} placeholder="Elige una unidad"
              options={activeUnits.map((u) => ({ value: u.id, label: u.identifier }))} />
            {unit && chargesSrc.data ? (
              <View testID="op-payment-balance" style={{ flexDirection: "row", gap: space[2], alignItems: "center" }}>
                {debt > 0 ? (
                  <><Text style={[type.body, { color: color.text.secondary }]}>Debe</Text><MoneyText amount={debt} tone="debt" /></>
                ) : <Text style={[type.body, { color: color.feedback.success.fg }]}>Al corriente</Text>}
              </View>
            ) : null}
            {unit ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
                <Button testID="op-payment-reminder" label="Enviar recordatorio" icon="notifications-outline" variant="ghost"
                  onPress={() => { setReminderError(false); setReminderOpen(true); }} />
                <Button testID="op-payment-statement" label="Estado de cuenta (CSV)" icon="download-outline" variant="ghost"
                  loading={downloading} onPress={downloadStatement} />
              </View>
            ) : null}
          </View>
          {chargesBlock()}
          {unit && charges.length ? (
            <>
              <TextField label="Monto recibido" kind="money" required testID="op-payment-amount" value={amount} onChangeText={setAmount}
                onBlur={() => setAmountTouched(true)} errorText={amountTouched ? amountProblem ?? undefined : undefined}
                warningText={amt > suggested && suggested > 0 ? "El excedente quedará como saldo a favor de la unidad." : undefined}
                helperText={`Suma de los cargos elegidos: ${formatMoney(suggested)}`} />
              <Select label="Forma de pago" testID="op-payment-method" value={method} onChange={setMethod} options={METHODS} />
              <AttachmentField label="Comprobante (opcional)" testID="payment-receipt-pick" value={receipt} onChange={setReceipt}
                target={{ orgId, purpose: "payment-receipt", unitId: unit.id }} disabledReason={canUseFiles ? null : NO_TASKS_FILES} />
              <Button testID="op-payment-submit" label="Registrar pago" icon="checkmark" onPress={submit} loading={submitting}
                disabled={!!amountProblem || !!chargesProblem} fullWidth={!wide} />
            </>
          ) : null}
        </View>
      )}
    </Card>
  );

  const pending = pendingSrc.data ?? [];
  const pendingCard = (
    <Card testID="op-payments-pending" padding="none" title={`Por confirmar · ${pending.length}`}>
      {pendingSrc.error && !pendingSrc.data ? (
        <ErrorState compact message="No pudimos cargar los pagos por confirmar." onRetry={pendingSrc.reload} />
      ) : !pendingSrc.data ? <LoadingState rows={2} /> : pending.length === 0 ? (
        <EmptyState compact icon="checkmark-done-outline" title="No hay pagos esperando confirmación." />
      ) : (
        <View>
          {pending.map((p, i) => (
            <ListRow key={p.id} testID={`op-payment-pending-${p.id}`} last={i === pending.length - 1}
              title={unitsSrc.data ? unitName(p.unitId) : "—"}
              subtitle={`${paymentMethodLabel(p.method)} · ${timeAgo(p.reportedAt)}`}
              trailing={<MoneyText amount={p.amount} />} trailingSub={<ReconciliationBadge status={p.reconciliationStatus ?? "PENDING"} />} />
          ))}
        </View>
      )}
    </Card>
  );

  return (
    <Screen testID="op-payments" maxWidth={layout.contentMaxWidth}>
      <Head><title>Pagos · condomina</title></Head>
      <PageHeader title="Pagos" subtitle="Registra los pagos que recibes. La administración los confirma." actions={scope.actionsLeft} />
      {scope.gate ?? (
        <View style={{ gap: space[4] }}>
          <FilesScopeBanner scope={scope} />
          <View style={{ flexDirection: wide ? "row" : "column", gap: space[4], alignItems: wide ? "flex-start" : "stretch" }}>
            <View style={{ flex: wide ? 7 : undefined, minWidth: 0 }}>{formCard}</View>
            <View style={{ flex: wide ? 5 : undefined, minWidth: 0 }}>{pendingCard}</View>
          </View>
        </View>
      )}
      <Dialog visible={reminderOpen} testID="op-payment-reminder-dialog" title={`¿Enviar recordatorio a ${unit?.identifier ?? "la unidad"}?`}
        onClose={() => setReminderOpen(false)}
        primary={{ label: "Enviar", onPress: sendReminder, loading: reminderBusy, testID: "op-payment-reminder-confirm" }}
        secondary={{ label: "Cancelar", onPress: () => setReminderOpen(false) }}>
        <View style={{ gap: space[3] }}>
          {reminderError ? <Banner tone="error" message="No pudimos enviar el recordatorio. Inténtalo más tarde." /> : null}
          <Text style={[type.body, { color: color.text.secondary }]}>Le llegará un aviso de pago con su saldo pendiente.</Text>
        </View>
      </Dialog>
    </Screen>
  );
}
