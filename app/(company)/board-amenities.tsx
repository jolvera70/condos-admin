// app/(company)/board-amenities.tsx — UI-PERSONAL V-4: áreas comunes y reservaciones de un condominio para el
// administrador / supervisor (OC-9: "Amenidades" y "Reservas de un área" juntas, con pestañas). ?tab=reservations y
// ?amenityId=… llegan desde la redirección de board-reservations. Migas y OC-10.
import { useLocalSearchParams } from "expo-router";
import React from "react";
import { CommonAreasView } from "../../components/amenities/CommonAreasView";
import { ScopedScreen, headerOf } from "../../components/boards/ScopedScreen";

export default function BoardAmenities() {
  const params = useLocalSearchParams<{ tab?: string; amenityId?: string }>();
  return (
    <ScopedScreen role="admin" testID="admin-common-areas" title="Áreas comunes">
      {(s) => <CommonAreasView orgId={s.orgId} boardId={s.boardId} boardName={s.boardName} mode="admin" header={headerOf(s)}
        initialTab={params.tab ? String(params.tab) : undefined} initialAmenityId={params.amenityId ? String(params.amenityId) : undefined} />}
    </ScopedScreen>
  );
}
