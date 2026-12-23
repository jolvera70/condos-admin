// app/(operator)/operativo/comunicados.tsx — UI-PERSONAL V-2: Comunicados del operativo (publicar y editar; sin archivar).
// S11-04 (ARQ-60): URL propia `/operativo/comunicados`; antes `/comunicados` chocaba con la del condómino y al abrir la
// URL directo ganaba la del condómino.
import React from "react";
import { AnnouncementsView } from "../../../components/announcements/AnnouncementsView";
import { ScopedScreen, headerOf } from "../../../components/boards/ScopedScreen";

export default function OperatorAnnouncements() {
  return (
    <ScopedScreen role="operativo" testID="op-announcements" title="Comunicados">
      {(s) => <AnnouncementsView key={s.boardId} orgId={s.orgId} boardId={s.boardId} boardName={s.boardName} mode="operativo"
        canUseFiles={s.canUseFiles(s.boardId)} header={headerOf(s)} />}
    </ScopedScreen>
  );
}
