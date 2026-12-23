// components/condomino/CondominoScreen.tsx — UI-CONDOMINO (ui-op-cond.md §3.2, OC-6): envoltorio de las pantallas del
// condómino. Todas usan la unidad elegida en el shell (useSelectedUnitStore + pickSelectedUnit), nunca `units[0]` ni un
// selector local. Mientras cargan las unidades, si fallan o si no hay unidad, muestra el estado en lugar de la vista.
import Head from "expo-router/head";
import React from "react";
import { Card, EmptyState, ErrorState, LoadingState, PageHeader, Screen, layout } from "@/theme";
import { MyUnit, pickSelectedUnit, useMyUnits, useSelectedUnitStore } from "../../lib/condomino";

/** Unidad del shell (la elegida o la primera activa). */
export function useCondominoUnit() {
  const { units, loading, error, reload } = useMyUnits();
  const selectedId = useSelectedUnitStore((s) => s.unitId);
  const unit = pickSelectedUnit(units, selectedId);
  return { unit, loading, error, reload };
}

export function CondominoScreen({ testID, title, subtitle, reading, children }: {
  testID: string; title: string;
  /** Subtítulo del encabezado mientras no hay unidad (la vista arma el suyo con "· Unidad X"). */
  subtitle?: string;
  /** Comunicados y Finanzas: ancho de lectura. */
  reading?: boolean;
  children: (unit: MyUnit) => React.ReactNode;
}) {
  const { unit, loading, error, reload } = useCondominoUnit();
  let gate: React.ReactNode = null;
  if (loading && !unit) gate = <LoadingState testID="co-unit-loading" variant="cards" rows={2} />;
  else if (error && !unit) gate = <Card><ErrorState testID="co-units-error" message="No pudimos cargar tu unidad." onRetry={reload} /></Card>;
  else if (!unit) {
    gate = (
      <Card>
        <EmptyState testID="co-no-unit" icon="home-outline" title="Todavía no tienes una unidad asignada"
          description="Pide a la administración de tu condominio que te vincule." />
      </Card>
    );
  }
  return (
    <Screen testID={testID} maxWidth={reading ? layout.readingMaxWidth : layout.contentMaxWidth}>
      <Head><title>{`${title} · condomina`}</title></Head>
      {gate ? (
        <>
          <PageHeader title={title} subtitle={subtitle} />
          {gate}
        </>
      ) : children(unit as MyUnit)}
    </Screen>
  );
}
