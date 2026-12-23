// app/(condomino)/finanzas.tsx — UI-CONDOMINO CO-4 + S11-06 (CF-016, sprint-11-diseno-reporte-financiero.md §3.2): versión
// para residentes del reporte financiero mensual del condominio de la unidad elegida en el shell (OC-6). La ven todas las
// personas con acceso a la unidad (hasta 4; decisión de Jorge: lo mismo que el principal). El servidor manda SIEMPRE la
// versión para residentes (sin detalle por unidad, proveedores ni archivos); aquí tampoco se dibujan. D-6: carga, error
// con "Reintentar", 403 propio y mes sin movimientos; un error nunca se ve como "sin datos".
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { Text, useWindowDimensions, View } from "react-native";
import {
  Banner, Button, Card, EmptyState, ErrorState, LoadingState, PageHeader, Select, color, layout, space, type, useToast,
} from "@/theme";
import { CondominoScreen } from "../../components/condomino/CondominoScreen";
import { FinanceKpiSkeleton, FinanceReportView } from "../../components/reports/FinanceReportView";
import { apiAuth } from "../../lib/api";
import { lastPeriods, periodLabel } from "../../lib/billingStats";
import type { MyUnit } from "../../lib/condomino";
import { downloadAuthed } from "../../lib/download";
import { financeFileName, isEmptyReport, longDate, type FinanceReportDto } from "../../lib/financeReport";
import { useSource } from "../../lib/useSource";
import { pdfErrorMessage } from "../../lib/workReport";

function Finance({ unit }: { unit: MyUnit }) {
  const router = useRouter();
  const toast = useToast();
  const { width } = useWindowDimensions();
  // Ancho de lectura (720): los bloques van en una columna (FinanceReportView lo hace para residentes).
  const mobile = width < layout.breakpointMobile;
  const periods = useMemo(() => lastPeriods(), []);
  const [period, setPeriod] = useState(periods[0]);
  const [busy, setBusy] = useState(false);
  const month = periodLabel(period);
  const src = useSource<FinanceReportDto>(`${unit.boardId}:${period}`, async () => (await apiAuth(
    `/board/boards/${encodeURIComponent(unit.boardId)}/financial-report?period=${period}&audience=residents`, "GET",
  )) as FinanceReportDto, "reporte financiero del condominio");

  const download = async () => {
    setBusy(true);
    try {
      await downloadAuthed(`/board/boards/${encodeURIComponent(unit.boardId)}/financial-report/pdf?period=${period}&audience=residents`,
        financeFileName(src.data?.board.name ?? "condominio", period, true));
      toast.show("Reporte descargado", "success");
    } catch (e) {
      console.error("No se pudo descargar el PDF del reporte financiero", (e as { status?: number } | null)?.status ?? "");
      toast.show(pdfErrorMessage((e as { status?: number } | null)?.status), "error");
    } finally {
      setBusy(false);
    }
  };

  let body: React.ReactNode;
  if (src.error === "forbidden") {
    body = <EmptyState testID="fin-forbidden" icon="lock-closed-outline" title="No tienes acceso a este condominio"
      description="Si crees que es un error, contacta a la administración." />;
  } else if (src.error && !src.data) {
    body = <ErrorState testID="fin-error" message="No pudimos generar el reporte financiero." onRetry={src.reload} />;
  } else if (!src.data) {
    body = (
      <View style={{ gap: space[6] }}>
        <FinanceKpiSkeleton mobile={mobile} admin={false} />
        <LoadingState variant="list" rows={4} testID="fin-loading" />
      </View>
    );
  } else if (isEmptyReport(src.data)) {
    body = <EmptyState testID="fin-empty" icon="stats-chart-outline" title={`Sin movimientos en ${month}`}
      description="No hay pagos conciliados, egresos ni cuotas en este mes. Elige otro mes." />;
  } else {
    body = <FinanceReportView report={src.data} audience="residents" mobile={mobile} />;
  }

  const r = src.data;
  return (
    <>
      <PageHeader title="Finanzas del condominio" subtitle={`Ingresos, gastos y cobranza de tu condominio · Unidad ${unit.identifier}`} />
      <View style={{ gap: space[6] }}>
        <Card>
          <View style={{ gap: space[3] }}>
            <View style={{ maxWidth: 320 }}>
              <Select label="Mes" testID="co-finance-period" value={period} onChange={setPeriod}
                options={periods.map((p) => ({ value: p, label: periodLabel(p, true) }))} />
            </View>
            {r && !src.error ? (
              r.inProgress ? (
                <Banner testID="fin-in-progress" tone="info"
                  message={`${periodLabel(period, true)} aún no termina: las cifras son al ${longDate(r.cutoffDate)} y pueden cambiar.`} />
              ) : (
                <Text testID="fin-cutoff" style={[type.caption, { color: color.text.muted }]}>{`Cifras al cierre del ${longDate(r.cutoffDate)}.`}</Text>
              )
            ) : null}
            <View style={{ alignItems: "flex-start" }}>
              <Button testID="co-finance-pdf" variant="secondary" icon="download-outline" label="Descargar PDF" loading={busy}
                loadingLabel="Generando PDF…" disabled={src.error === "forbidden" || (!src.data && !src.error)} onPress={download} />
            </View>
          </View>
        </Card>
        {body}
        <Card title="¿Y tu unidad?">
          <Text style={[type.body, { color: color.text.secondary }]}>Consulta tu saldo y tus pagos.</Text>
          <View style={{ alignItems: "flex-start" }}>
            <Button testID="co-finance-my-payments" label="Ver mis pagos" variant="secondary" icon="card-outline"
              onPress={() => router.push("/(condomino)/mis-pagos" as any)} />
          </View>
        </Card>
      </View>
    </>
  );
}

export default function FinanzasCondominio() {
  return (
    <CondominoScreen testID="co-finance" title="Finanzas del condominio" subtitle="Ingresos, gastos y cobranza de tu condominio" reading>
      {(unit) => <Finance key={unit.id} unit={unit} />}
    </CondominoScreen>
  );
}
