// app/(condomino)/comunicados.tsx — UI-CONDOMINO CO-3 (ui-op-cond.md): comunicados del condominio de la unidad elegida
// en el shell (OC-6), con la vista compartida V-2 en modo condómino: una sola petición, "Nuevo" en los de 7 días o
// menos, cuerpo en 6 líneas con "Ver más" y el adjunto con FileLink. Un error se ve como error, no como lista vacía.
import React from "react";
import { AnnouncementsView } from "../../components/announcements/AnnouncementsView";
import { CondominoScreen } from "../../components/condomino/CondominoScreen";

export default function ComunicadosCondomino() {
  return (
    <CondominoScreen testID="co-announcements" title="Comunicados" subtitle="Avisos de la administración de tu condominio" reading>
      {(unit) => (
        <AnnouncementsView key={unit.id} mode="condomino" orgId={unit.orgId} boardId={unit.boardId} boardName="tu condominio"
          canUseFiles header={{}} subtitle={`Avisos de la administración de tu condominio · Unidad ${unit.identifier}`} />
      )}
    </CondominoScreen>
  );
}
