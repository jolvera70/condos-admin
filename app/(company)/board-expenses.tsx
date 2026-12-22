// app/(company)/board-expenses.tsx — UI-PERSONAL V-3: Egresos de un condominio para el administrador / supervisor
// (registrar, consultar y cancelar con confirmación). Migas "Condominios › {condominio}"; 403 → OC-10.
import React from "react";
import { ExpensesView } from "../../components/expenses/ExpensesView";
import { ScopedScreen, headerOf } from "../../components/boards/ScopedScreen";

export default function BoardExpenses() {
  return (
    <ScopedScreen role="admin" testID="admin-expenses" title="Egresos">
      {(s) => <ExpensesView orgId={s.orgId} boardId={s.boardId} boardName={s.boardName} mode="admin" canUseFiles header={headerOf(s)} />}
    </ScopedScreen>
  );
}
