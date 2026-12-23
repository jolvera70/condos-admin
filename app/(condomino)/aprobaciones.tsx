// app/(condomino)/aprobaciones.tsx — UI-CONDOMINO (OC-1, decisión de Jorge 2026-12-22): "Aprobaciones" del comité de vigilancia sale
// del menú (era un "Próximamente" sin función). La ruta se conserva y lleva al inicio del condómino. Backlog: OC-BL-3.
import { Redirect } from "expo-router";
import React from "react";

export default function AprobacionesRedirect() {
  return <Redirect href={"/(condomino)" as any} />;
}
