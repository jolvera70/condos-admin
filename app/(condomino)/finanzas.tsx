// app/(condomino)/finanzas.tsx — UI-CONDOMINO CO-4 (ui-op-cond.md): cobranza del condominio de la unidad elegida en el
// shell (OC-6), por mes en CDMX (últimos 12). Sin "Fondo de reserva" ni "Gasto del mes" (OC-BL-1: el servidor no tiene
// un resumen de egresos para residentes). D-6: carga, error con "Reintentar" y 403 propio; un error nunca se ve como
// "sin datos".
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { Button, Card, EmptyState, ErrorState, PageHeader, Select, Skeleton, color, formatMoney, space, toNumber, type } from "@/theme";
import { CollectionBar } from "../../components/boards/CollectionBar";
import { CondominoScreen } from "../../components/condomino/CondominoScreen";
import { apiAuth } from "../../lib/api";
import { type BoardCollection, collectionPercent, lastPeriods, periodLabel } from "../../lib/billingStats";
import type { MyUnit } from "../../lib/condomino";
import { useSource } from "../../lib/useSource";

function Finance({ unit }: { unit: MyUnit }) {
  const router = useRouter();
  const periods = useMemo(() => lastPeriods(), []);
  const [period, setPeriod] = useState(periods[0]);
  const month = periodLabel(period);
  const src = useSource<BoardCollection>(`${unit.orgId}:${unit.boardId}:${period}`, async () => (await apiAuth(
    `/billing/stats/collection-by-board/mine?orgId=${encodeURIComponent(unit.orgId)}&boardId=${encodeURIComponent(unit.boardId)}&period=${period}`,
    "GET",
  )) ?? {}, "cobranza del condominio");

  const collection = () => {
    if (src.error === "forbidden") {
      return <ErrorState testID="co-finance-error" compact message="No tienes acceso a esta información." description="Si crees que es un error, contacta a la administración." />;
    }
    if (src.error && !src.data) return <ErrorState testID="co-finance-error" compact message="No pudimos cargar la cobranza." onRetry={src.reload} />;
    if (!src.data) {
      return (
        <View testID="co-finance-loading" style={{ gap: space[3] }}>
          <Skeleton width={96} height={40} />
          <Skeleton width="100%" height={8} />
          <Skeleton width="70%" />
        </View>
      );
    }
    const billed = toNumber(src.data.billed);
    if (billed <= 0) return <EmptyState testID="co-finance-empty" compact icon="receipt-outline" title={`Aún no hay cuotas de ${month}.`} />;
    const pct = collectionPercent(src.data);
    return (
      <View style={{ gap: space[3] }}>
        <Text testID="co-finance-percent" style={[type.display, { color: color.text.primary, fontVariant: ["tabular-nums"] }]}>{`${Math.round(pct)} %`}</Text>
        <CollectionBar value={pct} name="tu condominio" showLabel={false} />
        <Text testID="co-finance-amounts" style={[type.body, { color: color.text.secondary }]}>
          {`Se han cobrado ${formatMoney(src.data.collected)} de ${formatMoney(billed)} en cuotas.`}
        </Text>
        <Text style={[type.caption, { color: color.text.muted }]}>Incluye las cuotas de todas las unidades del condominio.</Text>
      </View>
    );
  };

  return (
    <>
      <PageHeader title="Finanzas del condominio" subtitle={`Cómo va la cobranza de tu condominio · Unidad ${unit.identifier}`} />
      <View style={{ gap: space[4] }}>
        <View style={{ maxWidth: 320 }}>
          <Select label="Mes" testID="co-finance-period" value={period} onChange={setPeriod}
            options={periods.map((p) => ({ value: p, label: periodLabel(p, true) }))} />
        </View>
        <Card testID="co-finance-collection" title={`Cobranza de ${month}`}>
          {collection()}
        </Card>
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
    <CondominoScreen testID="co-finance" title="Finanzas del condominio" subtitle="Cómo va la cobranza de tu condominio" reading>
      {(unit) => <Finance key={unit.id} unit={unit} />}
    </CondominoScreen>
  );
}
