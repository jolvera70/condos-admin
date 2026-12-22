// app/(company)/board-units.tsx — UI-PERSONAL V-1: Unidades de un condominio para el administrador / supervisor
// (agregar, editar, dar acceso al condómino y dar de baja). Migas "Condominios › {condominio}" y OC-10.
import React from "react";
import { UnitsView } from "../../components/units/UnitsView";
import { ScopedScreen, headerOf } from "../../components/boards/ScopedScreen";

export default function BoardUnits() {
  return (
    <ScopedScreen role="admin" testID="admin-units" title="Unidades">
      {(s) => <UnitsView orgId={s.orgId} boardId={s.boardId} boardName={s.boardName} mode="admin" header={headerOf(s)} />}
    </ScopedScreen>
  );
}
