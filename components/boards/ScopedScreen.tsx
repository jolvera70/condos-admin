// components/boards/ScopedScreen.tsx — UI-PERSONAL (§3.2): envoltorio delgado de cada ruta de sección del condominio.
// Resuelve el condominio (useBoardScope) y, si falta o está cargando, muestra el `gate` con el encabezado de la sección.
import Head from "expo-router/head";
import React from "react";
import { PageHeader, Screen } from "@/theme";
import { useBoardScope, type BoardScope, type ScopeRole } from "./useBoardScope";

export function ScopedScreen({ role, testID, title, children }: {
  role: ScopeRole; testID: string; title: string; children: (scope: BoardScope) => React.ReactNode;
}) {
  const scope = useBoardScope(role);
  return (
    <Screen testID={testID}>
      <Head><title>{`${title} · condomina`}</title></Head>
      {scope.gate ? (
        <>
          <PageHeader title={title} breadcrumb={scope.breadcrumb} actions={scope.actionsLeft} />
          {scope.gate}
        </>
      ) : children(scope)}
    </Screen>
  );
}

/** Lo que cada vista necesita del encabezado según el rol. */
export type ViewHeader = { breadcrumb?: { label: string; onPress?: () => void }[]; actionsLeft?: React.ReactNode };
export const headerOf = (s: BoardScope): ViewHeader => ({ breadcrumb: s.breadcrumb, actionsLeft: s.actionsLeft });
