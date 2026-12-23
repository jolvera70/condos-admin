// app/(operator)/egresos.tsx — UI-PERSONAL V-3: Egresos del operativo (registrar y consultar; sin cancelar).
import React from "react";
import { ExpensesView } from "../../components/expenses/ExpensesView";
import { ScopedScreen, headerOf } from "../../components/boards/ScopedScreen";

export default function OperatorExpenses() {
  return (
    <ScopedScreen role="operativo" testID="op-expenses" title="Egresos">
      {(s) => <ExpensesView key={s.boardId} orgId={s.orgId} boardId={s.boardId} boardName={s.boardName} mode="operativo"
        canUseFiles={s.canUseFiles(s.boardId)} header={headerOf(s)} />}
    </ScopedScreen>
  );
}
