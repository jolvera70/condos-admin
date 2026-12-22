// app/(operator)/configuracion.tsx — UI-PERSONAL (OC-1, decisión de Jorge 2026-12-22): "Configuración" sale del menú
// del operativo (era un "Próximamente" sin función). La ruta se conserva y lleva al inicio del operativo.
// Preferencias del operativo: OC-BL-4 (backlog).
import { Redirect } from "expo-router";
import React from "react";

export default function OperatorSettingsRedirect() {
  return <Redirect href={"/(operator)" as any} />;
}
