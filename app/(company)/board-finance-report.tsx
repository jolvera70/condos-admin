// app/(company)/board-finance-report.tsx — S11-06 (CF-016, sprint-11-diseno-reporte-financiero.md §5): reporte financiero
// mensual de UN condominio para el comité y la asamblea. Pantalla propia (?boardId&orgId&boardName&period=AAAA-MM) para
// compartir la URL. Datos de GET /board/boards/{id}/financial-report (BE-11.6-2); PDF de administración y para residentes
// (BE-11.6-3) con token → blob. Saldo inicial (BE-11.6-5, decisión de Jorge): solo el ADMINISTRADOR lo registra o corrige
// (el servidor decide y lo indica con canEditOpeningBalance), con Dialog y confirmación.
import { useLocalSearchParams, useRouter } from "expo-router";
import { OrgGateScreen, useActiveOrg } from "../../components/admin/useActiveOrg";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Text, useWindowDimensions, View } from "react-native";
import {
  Banner, Button, Card, Dialog, EmptyState, ErrorState, LoadingState, PageHeader, Screen, Select, TextField, color, formatMoney,
  layout, space, type, useToast,
} from "@/theme";
import { FinanceKpiSkeleton, FinanceReportView } from "../../components/reports/FinanceReportView";
import { apiAuth } from "../../lib/api";
import { currentPeriod, lastPeriods, periodLabel } from "../../lib/billingStats";
import { downloadAuthed } from "../../lib/download";
import {
  financeFileName, isEmptyReport, longDate, openingDateOptions, openingProblem, parseSignedMoney, type FinanceReportDto,
} from "../../lib/financeReport";
import { pdfErrorMessage } from "../../lib/workReport";

type Load = { state: "loading" | "ok" | "error" | "forbidden"; data: FinanceReportDto | null };

export default function BoardFinanceReportScreen() {
  const params = useLocalSearchParams<{ boardId?: string; orgId?: string; boardName?: string; period?: string }>();
  const boardId = String(params.boardId ?? "");
  // UI-SUPERADMIN (SA-REV-01): el superadmin ve la empresa activa (toma `?orgId=`) en el selector y en las migas.
  const active = useActiveOrg();
  const gated = !!active.gate;
  const router = useRouter();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const mobile = width < layout.breakpointMobile;

  const periods = useMemo(() => lastPeriods(), []);
  const initial = params.period && periods.includes(String(params.period)) ? String(params.period) : periods[0];
  const [period, setPeriodState] = useState(initial);
  const setPeriod = (p: string) => {
    setPeriodState(p);
    router.setParams({ period: p } as any);
  };

  const [report, setReport] = useState<Load>({ state: "loading", data: null });
  const [busy, setBusy] = useState<null | "admin" | "residents">(null);

  const load = useCallback(async () => {
    if (!boardId || gated) return;
    setReport((r) => ({ state: "loading", data: r.data }));
    try {
      const data = (await apiAuth(`/board/boards/${encodeURIComponent(boardId)}/financial-report?period=${encodeURIComponent(period)}`, "GET")) as FinanceReportDto;
      setReport({ state: "ok", data });
    } catch (e: any) {
      console.error("No se pudo cargar el reporte financiero", e?.status ?? "");
      setReport({ state: e?.status === 403 ? "forbidden" : "error", data: null });
    }
  }, [boardId, period, gated]);

  useEffect(() => { load(); }, [load]);

  const boardName = report.data?.board.name || String(params.boardName ?? "") || "Condominio";
  const month = periodLabel(period);
  const goBoards = () => router.push("/(company)/boards" as any);

  const download = async (audience: "admin" | "residents") => {
    setBusy(audience);
    try {
      const q = `period=${encodeURIComponent(period)}${audience === "residents" ? "&audience=residents" : ""}`;
      await downloadAuthed(`/board/boards/${encodeURIComponent(boardId)}/financial-report/pdf?${q}`, financeFileName(boardName, period, audience === "residents"));
      toast.show("Reporte descargado", "success");
    } catch (e) {
      console.error("No se pudo descargar el PDF del reporte financiero", (e as { status?: number } | null)?.status ?? "");
      toast.show(pdfErrorMessage((e as { status?: number } | null)?.status), "error");
    } finally {
      setBusy(null);
    }
  };

  const pdfDisabled = report.state === "loading" || report.state === "forbidden" || !!busy;
  const actions = (
    <View style={{ flexDirection: mobile ? "column" : "row", gap: space[2] }}>
      <Button testID="fin-pdf" icon="download-outline" label="Descargar PDF" loading={busy === "admin"} loadingLabel="Generando PDF…"
        disabled={pdfDisabled && busy !== "admin"} onPress={() => download("admin")} fullWidth={mobile} />
      <Button testID="fin-pdf-residents" variant="secondary" icon="people-outline" label="PDF para residentes" loading={busy === "residents"}
        loadingLabel="Generando PDF…" disabled={pdfDisabled && busy !== "residents"} onPress={() => download("residents")} fullWidth={mobile} />
    </View>
  );

  /* ---------------- Saldo inicial (Dialog con confirmación) ---------------- */
  const [opening, setOpening] = useState<null | { amount: string; asOf: string; confirm: boolean; error: string | null; saving: boolean }>(null);
  const dateOptions = useMemo(() => openingDateOptions(currentPeriod()), []);
  const openOpening = () => {
    const o = report.data?.balance.opening;
    // S11-07 (S11-REV-04): por defecto, el primer mes con movimientos (si está en la lista) y no el mes actual, para que
    // aceptar el valor propuesto no deje los meses anteriores en "Sin datos antes del …".
    const since = report.data?.balance.cumulative?.since;
    const firstMonth = since ? dateOptions.find((d) => d.value === `${since}-01`)?.value : undefined;
    setOpening({ amount: o ? String(o.amount) : "", asOf: o?.asOf ?? firstMonth ?? dateOptions[0].value, confirm: false, error: null, saving: false });
  };
  const saveOpening = async () => {
    if (!opening) return;
    const problem = openingProblem(opening.amount, opening.asOf);
    if (problem) { setOpening({ ...opening, error: problem, confirm: false }); return; }
    if (!opening.confirm) { setOpening({ ...opening, confirm: true, error: null }); return; }
    setOpening({ ...opening, saving: true });
    try {
      await apiAuth(`/board/boards/${encodeURIComponent(boardId)}/opening-balance`, "PUT",
        { amount: parseSignedMoney(opening.amount).toFixed(2), asOf: opening.asOf });
      setOpening(null);
      toast.show("Saldo inicial guardado", "success");
      load();
    } catch (e: any) {
      console.error("No se pudo guardar el saldo inicial", e?.status ?? "");
      const msg = e?.status === 409 ? "Alguien más cambió el saldo inicial al mismo tiempo. Cierra y vuelve a intentarlo."
        : e?.status === 403 ? "Solo la administración puede registrar el saldo inicial."
        : e?.status === 400 ? "Revisa el monto y la fecha del saldo inicial." : "No pudimos guardar el saldo inicial. Inténtalo de nuevo.";
      setOpening((o) => (o ? { ...o, saving: false, confirm: false, error: msg } : o));
    }
  };
  const editing = !!report.data?.balance.opening;
  const openingDialog = (
    <Dialog testID="fin-opening-dialog" visible={!!opening} onClose={() => setOpening(null)}
      title={editing ? "Corregir saldo inicial" : "Registrar saldo inicial"}
      secondary={{ label: opening?.confirm ? "Volver" : "Cancelar", testID: "fin-opening-cancel",
        onPress: () => (opening?.confirm ? setOpening({ ...opening, confirm: false }) : setOpening(null)) }}
      primary={{ label: opening?.confirm ? "Sí, guardar" : "Continuar", testID: "fin-opening-save", loading: opening?.saving, onPress: saveOpening }}>
      {opening ? (
        opening.confirm ? (
          <View style={{ gap: space[3] }} testID="fin-opening-confirm">
            <Text style={[type.body, { color: color.text.primary }]}>
              {`¿Guardar un saldo inicial de ${formatMoney(parseSignedMoney(opening.amount))} al ${longDate(opening.asOf)}?`}
            </Text>
            <Text style={[type.body, { color: color.text.secondary }]}>
              Cambia el saldo de todos los reportes desde esa fecha, también los que ven los condóminos. El cambio queda registrado con tu nombre.
            </Text>
          </View>
        ) : (
          <View style={{ gap: space[4] }}>
            <Text style={[type.body, { color: color.text.secondary }]}>
              Es el dinero que tenía el condominio al empezar a usar Condomina. Puede ser 0 o negativo si había deudas.
            </Text>
            <TextField testID="fin-opening-amount" label="Monto" kind="money" value={opening.amount} keyboardType="numbers-and-punctuation"
              onChangeText={(v) => setOpening({ ...opening, amount: v, error: null })} placeholder="0.00" />
            <Select testID="fin-opening-date" label="Saldo al día" value={opening.asOf} options={dateOptions}
              onChange={(v) => setOpening({ ...opening, asOf: v, error: null })} helperText="Siempre el día 1 de un mes, en hora de la Ciudad de México." />
            {opening.error ? (
              <Text testID="fin-opening-error" accessibilityRole="alert" style={[type.caption, { color: color.feedback.error.fg }]}>{opening.error}</Text>
            ) : null}
          </View>
        )
      ) : null}
    </Dialog>
  );

  /* ---------------- secciones ---------------- */
  const r = report.data;
  const periodCard = (
    <Card>
      <View style={{ gap: space[3] }}>
        <View style={{ maxWidth: mobile ? undefined : 360 }}>
          <Select testID="fin-period" label="Mes" value={period} options={periods.map((p) => ({ value: p, label: periodLabel(p, true) }))} onChange={setPeriod} />
        </View>
        {r && report.state === "ok" ? (
          r.inProgress ? (
            <Banner testID="fin-in-progress" tone="info"
              message={`${periodLabel(period, true)} aún no termina: las cifras son al ${longDate(r.cutoffDate)} y pueden cambiar.`} />
          ) : (
            <Text testID="fin-cutoff" style={[type.caption, { color: color.text.muted }]}>{`Cifras al cierre del ${longDate(r.cutoffDate)}.`}</Text>
          )
        ) : null}
      </View>
    </Card>
  );

  let body: React.ReactNode;
  if (report.state === "forbidden") {
    body = <EmptyState testID="fin-forbidden" icon="lock-closed-outline" title="No tienes acceso a este condominio"
      description="Pide a la administración que te asigne este condominio." />;
  } else if (report.state === "error") {
    body = <ErrorState testID="fin-error" message="No pudimos generar el reporte financiero." onRetry={load} />;
  } else if (report.state === "loading" || !r) {
    body = (
      <View style={{ gap: space[6] }}>
        <FinanceKpiSkeleton mobile={mobile} />
        <LoadingState variant="list" rows={4} testID="fin-loading" />
      </View>
    );
  } else if (isEmptyReport(r)) {
    body = (
      <View style={{ gap: space[4] }}>
        <EmptyState testID="fin-empty" icon="stats-chart-outline" title={`Sin movimientos en ${month}`}
          description="No hay pagos conciliados, egresos ni cuotas en este mes. Elige otro mes." />
        {r.canEditOpeningBalance && r.balance.mode === "NONE" ? (
          <View style={{ alignItems: "center" }}>
            <Button testID="fin-opening-register" variant="secondary" icon="add" label="Registrar saldo inicial" onPress={openOpening} />
          </View>
        ) : null}
      </View>
    );
  } else {
    body = <FinanceReportView report={r} audience="admin" mobile={mobile} onEditOpening={r.canEditOpeningBalance ? openOpening : undefined} />;
  }

  if (active.gate) return <OrgGateScreen testID="finance-report" title="Reporte financiero" active={active} />;

  return (
    <Screen testID="finance-report" maxWidth={1120}>
      <PageHeader breadcrumb={[...(active.crumbs ?? []), { label: "Condominios", onPress: goBoards }, { label: boardName }]}
        title="Reporte financiero" subtitle={`${boardName} · Para el comité y la asamblea`} actions={mobile ? undefined : actions} />
      {mobile ? <View style={{ marginTop: -space[3], marginBottom: space[5] }}>{actions}</View> : null}
      <View style={{ gap: space[6] }}>
        {periodCard}
        {body}
      </View>
      {openingDialog}
    </Screen>
  );
}
