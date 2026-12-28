// app/admin/board-tasks.tsx — UI-SUPERADMIN (SA-D2): ruta vieja; el superadmin usa (company)/board-tasks con la empresa activa.
import React from "react";
import { LegacyRedirect } from "../../components/admin/LegacyRedirect";

export default function Legacy() {
  return <LegacyRedirect to="/(company)/board-tasks" />;
}
