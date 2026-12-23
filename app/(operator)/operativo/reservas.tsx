// app/(operator)/reservas.tsx — UI-PERSONAL V-4: reservaciones y áreas comunes del operativo (crear área, OC-7, y
// cancelar reservaciones; no edita, activa ni desactiva áreas).
import React from "react";
import { CommonAreasView } from "../../components/amenities/CommonAreasView";
import { ScopedScreen, headerOf } from "../../components/boards/ScopedScreen";

export default function OperatorReservations() {
  return (
    <ScopedScreen role="operativo" testID="op-reservations" title="Reservas">
      {(s) => <CommonAreasView key={s.boardId} orgId={s.orgId} boardId={s.boardId} boardName={s.boardName} mode="operativo" header={headerOf(s)} />}
    </ScopedScreen>
  );
}
