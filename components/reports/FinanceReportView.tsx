// components/reports/FinanceReportView.tsx — S11-06 (CF-016, sprint-11-diseno-reporte-financiero.md §5): bloques 3–7 del
// reporte financiero mensual (resumen, saldo del condominio, ingresos, egresos por categoría, cuotas del mes, morosidad y
// egresos con comprobantes). Lo usan la pantalla de la administración y Finanzas del condómino. Solo pinta lo que trae
// el JSON: la versión para residentes ya llega sin detalle por unidad, proveedor ni archivos (lo quita el servidor) y,
// por si acaso, aquí tampoco se dibujan.
import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import { Text, View } from "react-native";
import {
  Badge, Banner, Button, Card, DataTable, KpiCard, color, expenseCategoryLabel, formatDate, formatDateTime, formatMoney, space,
  toNumber, type,
} from "@/theme";
import { FileLink } from "../files/FileLink";
import { HBarList } from "./Bars";
import {
  agingLabel, balanceKpi, collectionBadge, conceptLabel, delinquentUnitsText, expensesCaption, financeSentence, longDate,
  netState, paymentsCaption, pendingReconciliationText, percent1, type FinanceAudience, type FinanceReportDto,
} from "../../lib/financeReport";
import { periodLabel } from "../../lib/billingStats";

const UNITS_PAGE = 20;
const EXPENSES_PAGE = 50;

type Props = {
  report: FinanceReportDto;
  audience: FinanceAudience;
  mobile: boolean;
  /** Solo administración con permiso (ADMINISTRADOR): abre el Dialog del saldo inicial. */
  onEditOpening?: () => void;
};

const strong = (s: string, testID?: string) => <Text testID={testID} style={[type.bodyStrong, { color: color.text.primary, fontVariant: ["tabular-nums"] }]}>{s}</Text>;

export function FinanceReportView({ report: r, audience, mobile, onEditOpening }: Props) {
  const admin = audience === "admin";
  const month = periodLabel(r.period);
  const cutoff = longDate(r.cutoffDate);
  const income = toNumber(r.income.total), out = toNumber(r.expenses.total);
  const net = netState(income, out);
  const bal = balanceKpi(r.balance);
  const [unitsShown, setUnitsShown] = useState(UNITS_PAGE);
  const [expShown, setExpShown] = useState(EXPENSES_PAGE);
  const kpiStyle = financeKpiStyle(mobile, admin);
  const canEdit = admin && !!r.canEditOpeningBalance && !!onEditOpening;
  const twoCols = !mobile && admin;
  const colStyle = twoCols ? { flex: 1, minWidth: 0 } : undefined;

  /* ---------------- 3. Resumen ---------------- */
  const kpis = (
    <View style={{ gap: space[3] }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[4] }}>
        <KpiCard testID="fin-kpi-income" label="Ingresos cobrados" value={formatMoney(income)} caption={paymentsCaption(r.income.payments)}
          tone="success" icon="cash-outline" style={kpiStyle} />
        <KpiCard testID="fin-kpi-expenses" label="Egresos" value={formatMoney(out)} caption={expensesCaption(r.expenses.count, r.expenses.withReceipt)}
          icon="wallet-outline" style={kpiStyle} />
        <KpiCard testID="fin-kpi-net" label="Saldo del mes" value={formatMoney(income - out)} tone={net.tone} icon={net.icon}
          caption={<Badge testID="fin-kpi-net-state" size="sm" tone={net.tone} icon={net.tone === "success" ? "checkmark-circle" : net.tone === "error" ? "alert-circle-outline" : "remove-outline"} label={net.label} />}
          style={kpiStyle} />
        <KpiCard testID="fin-kpi-cumulative" label={bal.label} value={bal.value} caption={bal.caption} icon="layers-outline" style={kpiStyle} />
      </View>
      <Text testID="fin-sentence" style={[type.body, { color: color.text.secondary }]}>{financeSentence(r.period, income, out)}</Text>
    </View>
  );

  /* ---------------- Saldo del condominio (decisión de Jorge: con saldo inicial) ---------------- */
  const balanceBlock = (() => {
    if (r.balance.mode === "NONE") {
      if (!canEdit) return null;
      return (
        <Banner testID="fin-opening-missing" tone="info" message={
          <View style={{ gap: space[2], alignItems: "flex-start" }}>
            <Text style={[type.body, { color: color.text.primary }]}>
              Registra el saldo con el que empezó el condominio para mostrar el saldo inicial y final de cada mes.
            </Text>
            <Button testID="fin-opening-register" label="Registrar saldo inicial" variant="secondary" icon="add" onPress={onEditOpening!} />
          </View>
        } />
      );
    }
    const op = r.balance.opening!;
    const who = admin && op.setAt ? ` Registrado por ${op.setByName || "la administración"} el ${formatDateTime(op.setAt)}.` : "";
    const edit = canEdit ? { label: "Corregir saldo inicial", onPress: onEditOpening!, testID: "fin-opening-edit" } : undefined;
    if (r.balance.mode === "BEFORE_OPENING") {
      return (
        <Card title="Saldo del condominio" testID="fin-balance" action={edit}>
          <Text testID="fin-before-opening" style={[type.body, { color: color.text.secondary }]}>
            {`Sin datos antes del ${longDate(op.asOf)}, fecha del saldo inicial. Elige un mes a partir de esa fecha para ver el saldo.`}
          </Text>
          {who ? <Text style={[type.caption, { color: color.text.muted }]}>{who.trim()}</Text> : null}
        </Card>
      );
    }
    const rows: Array<{ k: string; label: string; v: string; bold?: boolean }> = [
      { k: "opening", label: "Saldo inicial del mes", v: formatMoney(r.balance.monthOpening ?? 0) },
      { k: "in", label: "Más ingresos cobrados", v: formatMoney(income) },
      { k: "out", label: "Menos egresos", v: formatMoney(-out) },
      { k: "closing", label: "Saldo final del mes", v: formatMoney(r.balance.monthClosing ?? 0), bold: true },
    ];
    return (
      <Card title="Saldo del condominio" testID="fin-balance" action={edit}>
        <View>
          {rows.map((x, i) => (
            <View key={x.k} testID={`fin-balance-${x.k}`} style={{ flexDirection: "row", justifyContent: "space-between", gap: space[3], paddingVertical: space[2],
              borderTopWidth: x.bold ? 1 : 0, borderTopColor: color.border.subtle, minHeight: 36, alignItems: "center" }}>
              <Text style={[x.bold ? type.bodyStrong : type.body, { color: color.text.primary, flex: 1 }]}>{x.label}</Text>
              <Text style={[x.bold ? type.bodyStrong : type.body, { color: color.text.primary, fontVariant: ["tabular-nums"] }]}>{x.v}</Text>
            </View>
          ))}
        </View>
        <Text testID="fin-opening-caption" style={[type.caption, { color: color.text.muted }]}>
          {`Incluye el saldo inicial de ${formatMoney(op.amount)} al ${longDate(op.asOf)}.${who}`}
        </Text>
      </Card>
    );
  })();

  /* ---------------- 4. Ingresos y egresos por categoría ---------------- */
  type IncomeRow = { key: string; label: string; amount: number; pct: string; total?: boolean };
  const incomeRows: IncomeRow[] = r.income.byConcept.map((c, i) => ({
    key: `${c.key}-${i}`, label: conceptLabel(c.key, c.concept, r.period), amount: toNumber(c.amount), pct: percent1(c.amount, income),
  }));
  if (incomeRows.length) incomeRows.push({ key: "total", label: "Total", amount: income, pct: "100.0 %", total: true });
  const pending = r.income.pendingReconciliation;
  const incomeCard = (
    <Card title="Ingresos por concepto" testID="fin-income" padding={incomeRows.length ? "none" : "md"} style={colStyle}>
      {!incomeRows.length ? (
        <Text style={[type.caption, { color: color.text.muted }]}>{`No hubo pagos conciliados en ${month}.`}</Text>
      ) : (
        <DataTable<IncomeRow> testID="fin-income-table" accessibilityLabel={`Ingresos por concepto de ${month}`} rows={incomeRows} rowKey={(x) => x.key}
          forceMobile={mobile ? true : undefined}
          columns={[
            { key: "concept", header: "Concepto", flex: 3, render: (x) => <Text style={[x.total ? type.bodyStrong : type.body, { color: color.text.primary }]}>{x.label}</Text> },
            { key: "amount", header: "Monto", flex: 1.4, align: "right", render: (x) => <Text style={[x.total ? type.bodyStrong : type.body, { color: color.text.primary, fontVariant: ["tabular-nums"] }]}>{formatMoney(x.amount)}</Text> },
            { key: "pct", header: "% del total", flex: 1, align: "right", render: (x) => <Text style={[x.total ? type.bodyStrong : type.body, { color: color.text.secondary, fontVariant: ["tabular-nums"] }]}>{x.pct}</Text> },
          ]}
          mobileRow={(x) => ({ title: x.label, subtitle: x.total ? undefined : `${x.pct} del total`, trailing: strong(formatMoney(x.amount)) })} />
      )}
      {pending && pending.count > 0 ? (
        <Text testID="fin-pending-reconciliation" style={[type.caption, { color: color.text.muted, padding: incomeRows.length ? space[4] : 0 }]}>
          {pendingReconciliationText(pending.count, pending.amount)}
        </Text>
      ) : null}
    </Card>
  );

  const cats = r.expenses.byCategory;
  const maxCat = Math.max(1, ...cats.map((c) => toNumber(c.amount)));
  const categoriesCard = (
    <Card title="Egresos por categoría" testID="fin-categories" style={colStyle}>
      {!cats.length ? (
        <Text style={[type.caption, { color: color.text.muted }]}>{`No se registraron egresos en ${month}.`}</Text>
      ) : (
        <View style={{ gap: space[3] }}>
          <HBarList testID="fin-categories-chart"
            accessibilityLabel={`Egresos por categoría: ${cats.map((c) => `${expenseCategoryLabel(c.category)} ${Math.round((toNumber(c.amount) / (out || 1)) * 100)} %`).join(", ")}.`}
            items={cats.map((c) => ({ key: c.category, label: expenseCategoryLabel(c.category), pct: (toNumber(c.amount) / maxCat) * 100,
              valueLabel: `${formatMoney(c.amount)} · ${percent1(c.amount, out)}` }))} />
          <Text style={[type.bodyStrong, { color: color.text.primary }]}>{`Total: ${formatMoney(out)}`}</Text>
        </View>
      )}
    </Card>
  );

  /* ---------------- 5. Cuotas del mes ---------------- */
  type ChargeRow = { key: string; label: string; billed: number; collected: number; total?: boolean };
  const mc = r.monthCharges;
  const chargeRows: ChargeRow[] = [];
  if (mc.regular.count > 0) chargeRows.push({ key: "regular", label: "Cuotas de mantenimiento", billed: toNumber(mc.regular.billed), collected: toNumber(mc.regular.collected) });
  if (mc.extraordinary.count > 0) chargeRows.push({ key: "extraordinary", label: "Cuotas extraordinarias", billed: toNumber(mc.extraordinary.billed), collected: toNumber(mc.extraordinary.collected) });
  if (chargeRows.length) {
    chargeRows.push({ key: "total", label: "Total", total: true, billed: chargeRows.reduce((s, x) => s + x.billed, 0), collected: chargeRows.reduce((s, x) => s + x.collected, 0) });
  }
  const rate = (x: ChargeRow) => {
    const b = collectionBadge(x.collected, x.billed);
    return b ? <Badge testID={`fin-charges-rate-${x.key}`} size="sm" tone={b.tone} icon={b.icon} label={`${percent1(x.collected, x.billed)} · ${b.label}`} />
      : <Text style={[type.body, { color: color.text.muted }]}>—</Text>;
  };
  const shortCut = formatDate(r.cutoffDate);
  const chargesCard = (
    <Card title="Cuotas del mes: generadas y cobradas" testID="fin-charges" padding={chargeRows.length ? "none" : "md"}>
      {!chargeRows.length ? (
        <Text style={[type.caption, { color: color.text.muted }]}>{`No se generaron cuotas en ${month}.`}</Text>
      ) : (
        <DataTable<ChargeRow> testID="fin-charges-table" accessibilityLabel={`Cuotas de ${month}`} rows={chargeRows} rowKey={(x) => x.key}
          columns={[
            { key: "type", header: "Tipo", flex: 2, render: (x) => <Text style={[x.total ? type.bodyStrong : type.body, { color: color.text.primary }]}>{x.label}</Text> },
            { key: "billed", header: "Generado", flex: 1.3, align: "right", render: (x) => formatMoney(x.billed) },
            { key: "collected", header: `Cobrado al ${shortCut}`, flex: 1.5, align: "right", render: (x) => formatMoney(x.collected) },
            { key: "pending", header: "Pendiente", flex: 1.3, align: "right", render: (x) => formatMoney(x.billed - x.collected) },
            { key: "rate", header: "Cobranza", flex: 1.6, align: "right", render: rate },
          ]}
          mobileRow={(x) => ({ title: x.label, subtitle: `${formatMoney(x.collected)} de ${formatMoney(x.billed)} · pendiente ${formatMoney(x.billed - x.collected)}`, trailing: rate(x) })} />
      )}
      <Text style={[type.caption, { color: color.text.muted, padding: chargeRows.length ? space[4] : 0 }]}>
        {`Cuenta lo pagado de las cuotas de ${month} hasta el ${cutoff}.`}
      </Text>
    </Card>
  );

  /* ---------------- 6. Morosidad ---------------- */
  const d = r.delinquency;
  type AgingRow = FinanceReportDto["delinquency"]["aging"][number];
  type UnitRow = NonNullable<FinanceReportDto["delinquency"]["byUnit"]>[number];
  const byUnit = admin ? d.byUnit ?? [] : [];
  const delinquencyCard = (
    <Card title={`Morosidad al ${cutoff}`} testID="fin-delinquency" padding="md">
      {d.units === 0 && toNumber(d.amount) === 0 ? (
        <View style={{ alignItems: "flex-start" }}>
          <Badge testID="fin-no-delinquency" tone="success" icon="checkmark-circle" label="Ninguna unidad tiene adeudo vencido" />
        </View>
      ) : (
        <View style={{ gap: space[4] }}>
          <View style={{ flexDirection: mobile ? "column" : "row", gap: space[6] }}>
            <View style={{ gap: space[1] }}>
              <Text style={[type.caption, { color: color.text.muted }]}>Unidades con adeudo vencido</Text>
              <Text testID="fin-delinquency-units" style={[type.h1, { color: color.text.primary, fontVariant: ["tabular-nums"] }]}>{delinquentUnitsText(d.units, r.unitsActive)}</Text>
            </View>
            <View style={{ gap: space[1] }}>
              <Text style={[type.caption, { color: color.text.muted }]}>Monto vencido</Text>
              <Text testID="fin-delinquency-amount" style={[type.h1, { color: color.text.primary, fontVariant: ["tabular-nums"] }]}>{formatMoney(d.amount)}</Text>
            </View>
          </View>
          <DataTable<AgingRow> testID="fin-aging" accessibilityLabel="Antigüedad del adeudo vencido" rows={d.aging} rowKey={(a) => a.key}
            columns={[
              { key: "range", header: "Antigüedad", flex: 2, render: (a) => agingLabel(a.key) },
              { key: "charges", header: "Cargos", align: "right", render: (a) => String(a.charges) },
              { key: "amount", header: "Monto", flex: 1.4, align: "right", render: (a) => formatMoney(a.amount) },
            ]}
            mobileRow={(a) => ({ title: agingLabel(a.key), subtitle: a.charges === 1 ? "1 cargo" : `${a.charges} cargos`, trailing: strong(formatMoney(a.amount)) })} />
        </View>
      )}
      {admin && byUnit.length > 0 ? (
        <View style={{ gap: space[2], marginTop: space[4] }}>
          <Text accessibilityRole="header" style={[type.h3, { color: color.text.primary }]}>Detalle por unidad</Text>
          <Text style={[type.caption, { color: color.text.muted }]}>Solo aparece en la versión para la administración.</Text>
          <DataTable<UnitRow> testID="fin-delinquency-table" accessibilityLabel="Unidades con adeudo vencido" rows={byUnit.slice(0, unitsShown)} rowKey={(u) => u.unitId}
            columns={[
              { key: "unit", header: "Unidad", flex: 1.4, render: (u) => <Text style={[type.bodyStrong, { color: color.text.primary }]}>{u.identifier}</Text> },
              { key: "owner", header: "Propietario", flex: 2, render: (u) => u.ownerName || <Text style={[type.body, { color: color.text.muted }]}>Sin propietario</Text> },
              { key: "charges", header: "Cargos vencidos", align: "right", render: (u) => String(u.charges) },
              { key: "since", header: "Vencido desde", flex: 1.3, render: (u) => formatDate(u.oldestDueDate ?? null) },
              { key: "amount", header: "Monto", flex: 1.3, align: "right", render: (u) => formatMoney(u.amount) },
            ]}
            mobileRow={(u) => ({ title: u.identifier, subtitle: `${u.ownerName || "Sin propietario"} · desde ${formatDate(u.oldestDueDate ?? null)}`, trailing: strong(formatMoney(u.amount)) })} />
          {byUnit.length > unitsShown ? (
            <Button testID="fin-delinquency-more" variant="ghost" label="Ver más" onPress={() => setUnitsShown((n) => n + UNITS_PAGE)} />
          ) : null}
        </View>
      ) : null}
    </Card>
  );

  /* ---------------- 7. Egresos y comprobantes ---------------- */
  type ExpenseRow = FinanceReportDto["expenses"]["items"][number];
  const items = r.expenses.items;
  const receipt = (e: ExpenseRow) => {
    if (!admin) {
      return (
        <View style={{ flexDirection: "row", alignItems: "center", gap: space[1] }} accessibilityLabel={e.hasReceipt ? "Con comprobante" : "Sin comprobante"}>
          <Ionicons name={e.hasReceipt ? "checkmark" : "close"} size={16} color={e.hasReceipt ? color.feedback.success.fg : color.text.muted} />
          <Text style={[type.body, { color: color.text.primary }]}>{e.hasReceipt ? "Sí" : "No"}</Text>
        </View>
      );
    }
    if (e.hasReceipt && e.receiptFileId) {
      return <FileLink testID={`fin-receipt-${e.id}`} fileId={e.receiptFileId} fileName={e.receiptFileName} fallbackLabel="Comprobante" />;
    }
    return <Badge testID={`fin-no-receipt-${e.id}`} size="sm" tone="warning" icon="alert-circle-outline" label="Sin comprobante" />;
  };
  const expensesCard = (
    <Card title={`Egresos del mes y comprobantes (${r.expenses.count})`} testID="fin-expenses" padding={items.length ? "none" : "md"}>
      {admin ? (
        <Text testID="fin-expenses-notice" style={[type.caption, { color: color.text.muted, paddingHorizontal: items.length ? space[4] : 0, paddingBottom: space[2] }]}>
          Los condóminos ven la fecha, el concepto, la categoría y el monto; no ven el proveedor ni los archivos.
        </Text>
      ) : null}
      {!items.length ? (
        <Text style={[type.caption, { color: color.text.muted }]}>{`No se registraron egresos en ${month}.`}</Text>
      ) : (
        <DataTable<ExpenseRow> testID="fin-expenses-table" accessibilityLabel={`Egresos de ${month}`} rows={items.slice(0, expShown)} rowKey={(e) => e.id}
          columns={[
            { key: "date", header: "Fecha", flex: 1.1, render: (e) => formatDate(e.expenseDate ?? null) },
            { key: "concept", header: "Concepto", flex: 2.2, render: (e) => <Text numberOfLines={2} style={[type.body, { color: color.text.primary }]}>{e.concept || "Sin concepto"}</Text> },
            { key: "category", header: "Categoría", flex: 1.3, render: (e) => expenseCategoryLabel(e.category) },
            ...(admin ? [{ key: "provider", header: "Proveedor", flex: 1.5, render: (e: ExpenseRow) => e.providerName
              ? <Text numberOfLines={1} style={[type.body, { color: color.text.primary }]}>{e.providerName}</Text>
              : <Text style={[type.body, { color: color.text.muted }]}>—</Text> }] : []),
            { key: "amount", header: "Monto", flex: 1.2, align: "right", render: (e) => formatMoney(e.amount) },
            { key: "receipt", header: "Comprobante", flex: admin ? 1.8 : 1.1, render: receipt },
          ]}
          mobileRow={(e) => ({ title: e.concept || "Sin concepto",
            subtitle: [formatDate(e.expenseDate ?? null), expenseCategoryLabel(e.category), admin ? e.providerName : null].filter(Boolean).join(" · "),
            trailing: strong(formatMoney(e.amount)), actions: receipt(e) })} />
      )}
      {items.length > expShown ? (
        <Button testID="fin-expenses-more" variant="ghost" label="Ver más" onPress={() => setExpShown((n) => n + EXPENSES_PAGE)} />
      ) : null}
    </Card>
  );

  return (
    <View style={{ gap: space[6] }}>
      {kpis}
      {balanceBlock}
      {/* Residentes: ancho de lectura (720), una columna. */}
      <View style={{ flexDirection: twoCols ? "row" : "column", gap: space[6], alignItems: twoCols ? "flex-start" : "stretch" }}>
        {incomeCard}
        {categoriesCard}
      </View>
      {chargesCard}
      {delinquencyCard}
      {expensesCard}
    </View>
  );
}

/**
 * S11-07 (S11-REV-01 / S11-REV-03): en móvil los KPIs van en UNA columna para que el monto nunca se parta a media cifra
 * ("$30,000 / .00" a 390 px con la rejilla 2×2); en el ancho de lectura del condómino (escritorio), rejilla 2×2 en lugar
 * de 3 + 1 estirado.
 */
export function financeKpiStyle(mobile: boolean, admin = true) {
  if (mobile) return { flexBasis: "100%" as const, minWidth: 0 };
  if (!admin) return { flexBasis: "45%" as const, minWidth: 0 };
  return undefined;
}

/** Skeleton de los KPIs mientras carga (D-6). */
export function FinanceKpiSkeleton({ mobile, admin = true }: { mobile: boolean; admin?: boolean }) {
  const s = financeKpiStyle(mobile, admin);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[4] }}>
      {["Ingresos cobrados", "Egresos", "Saldo del mes", "Acumulado"].map((l) => <KpiCard key={l} label={l} value="" loading style={s} />)}
    </View>
  );
}
