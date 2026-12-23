// app/(company)/board-reservations.tsx — UI-PERSONAL V-4 (OC-9): las reservaciones de un área ahora viven en
// Áreas comunes › Reservaciones (todas las áreas en una sola vista). Esta ruta se conserva para los enlaces viejos.
import { Redirect, useLocalSearchParams } from "expo-router";
import React from "react";

export default function BoardReservationsRedirect() {
  const p = useLocalSearchParams<{ boardId?: string; orgId?: string; boardName?: string; amenityId?: string }>();
  const params: Record<string, string> = { tab: "reservations" };
  for (const k of ["boardId", "orgId", "boardName", "amenityId"] as const) if (p[k]) params[k] = String(p[k]);
  return <Redirect href={{ pathname: "/(company)/board-amenities", params } as any} />;
}
