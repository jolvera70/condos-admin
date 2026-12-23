// app/(operator)/operativo/reservas.tsx — UI-PERSONAL V-4: reservaciones y áreas comunes del operativo (crear área, OC-7, y
// cancelar reservaciones; no edita, activa ni desactiva áreas).
// S11-07 (ARQ-60b): URL propia `/operativo/reservas`; `/reservas` es la del condómino (y redirige aquí al operativo).
import React from "react";
import { CommonAreasView } from "../../../components/amenities/CommonAreasView";
import { ScopedScreen, headerOf } from "../../../components/boards/ScopedScreen";

export default function OperatorReservations() {
  return (
    <ScopedScreen role="operativo" testID="op-reservations" title="Reservas">
      {(s) => <CommonAreasView key={s.boardId} orgId={s.orgId} boardId={s.boardId} boardName={s.boardName} mode="operativo" header={headerOf(s)} />}
    </ScopedScreen>
  );
}
