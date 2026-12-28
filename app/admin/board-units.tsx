// app/admin/board-units.tsx — UI-SUPERADMIN (SA-D2): ruta vieja; el superadmin usa (company)/board-units con la empresa activa.
import React from "react";
import { LegacyRedirect } from "../../components/admin/LegacyRedirect";

export default function Legacy() {
  return <LegacyRedirect to="/(company)/board-units" />;
}
