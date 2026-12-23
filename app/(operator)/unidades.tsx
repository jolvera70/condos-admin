// app/(operator)/unidades.tsx — UI-PERSONAL V-1: Unidades del operativo (agregar y dar de baja / reactivar, OC-7).
import React from "react";
import { UnitsView } from "../../components/units/UnitsView";
import { ScopedScreen, headerOf } from "../../components/boards/ScopedScreen";

export default function OperatorUnits() {
  return (
    <ScopedScreen role="operativo" testID="op-units" title="Unidades">
      {(s) => <UnitsView key={s.boardId} orgId={s.orgId} boardId={s.boardId} boardName={s.boardName} mode="operativo" header={headerOf(s)} />}
    </ScopedScreen>
  );
}
