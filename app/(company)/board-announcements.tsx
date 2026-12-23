// app/(company)/board-announcements.tsx — UI-PERSONAL V-2: Comunicados de un condominio para el administrador /
// supervisor (publicar, editar, archivar con confirmación y pestaña Archivados). Migas y OC-10.
import React from "react";
import { AnnouncementsView } from "../../components/announcements/AnnouncementsView";
import { ScopedScreen, headerOf } from "../../components/boards/ScopedScreen";

export default function BoardAnnouncements() {
  return (
    <ScopedScreen role="admin" testID="admin-announcements" title="Comunicados">
      {(s) => <AnnouncementsView orgId={s.orgId} boardId={s.boardId} boardName={s.boardName} mode="admin" canUseFiles header={headerOf(s)} />}
    </ScopedScreen>
  );
}
