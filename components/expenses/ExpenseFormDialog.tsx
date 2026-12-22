// components/expenses/ExpenseFormDialog.tsx — UI-PERSONAL V-3: registrar un egreso en un Dialog validado. Fecha por
// defecto: hoy en CDMX (todayCdmx). Comprobante con AttachmentField (purpose expense-receipt, S9-07).
import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { Banner, DateField, Dialog, Select, TextField, expenseCategoryLabel, space } from "@/theme";
import { AttachmentField, type AttachmentValue } from "../files/AttachmentField";
import { todayCdmx } from "../tasks/logic";
import { apiAuth } from "../../lib/api";
import { parseMoneyInput } from "../../lib/charges";
import { EXPENSE_CATEGORIES, EXPENSE_METHODS, ExpenseForm, expenseProblems } from "../../lib/expenses";
import { OPERATOR_UPLOAD_FORBIDDEN } from "../../lib/files";

const EMPTY = (): ExpenseForm => ({ concept: "", category: "", provider: "", amount: "", date: todayCdmx(), method: "TRANSFER", notes: "" });

export function ExpenseFormDialog({ visible, orgId, boardId, canUseFiles, onClose, onSaved }: {
  visible: boolean; orgId: string; boardId: string; canUseFiles: boolean; onClose: () => void;
  /** Recibe la fecha registrada para que la lista cambie al mes de ese egreso. */
  onSaved: (expenseDate: string) => void;
}) {
  const [f, setF] = useState<ExpenseForm>(EMPTY);
  const [receipt, setReceipt] = useState<AttachmentValue>(null);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (visible) { setF(EMPTY()); setReceipt(null); setTouched({}); setAttempted(false); setError(null); setSaving(false); } }, [visible]);

  const today = todayCdmx();
  const problems = expenseProblems(f, today);
  const invalid = Object.keys(problems).length > 0;
  const set = (k: keyof ExpenseForm) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const touch = (k: string) => () => setTouched((t) => ({ ...t, [k]: true }));
  const show = (k: keyof ExpenseForm) => (touched[k] || attempted ? problems[k] : undefined);

  const submit = async () => {
    setAttempted(true);
    if (invalid || saving) return;
    setSaving(true);
    setError(null);
    try {
      await apiAuth(`/billing/boards/${encodeURIComponent(boardId)}/expenses?orgId=${encodeURIComponent(orgId)}`, "POST", {
        concept: f.concept.trim(), category: f.category, providerName: f.provider.trim() || undefined,
        amount: parseMoneyInput(f.amount), method: f.method, expenseDate: f.date,
        receiptFileId: receipt?.fileId || undefined, receiptFileName: receipt?.fileName || undefined,
        notes: f.notes.trim() || undefined,
      });
      onSaved(f.date);
    } catch (e: any) {
      console.warn("[ExpenseFormDialog] falló registrar egreso", e?.status ?? "");
      setError(e?.status === 403 ? "No tienes permiso para hacer este cambio."
        : e?.status === 400 ? "Revisa los datos del egreso: el servidor no los aceptó." : "No pudimos guardar. Inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog visible={visible} scrollable testID="expense-form" title="Registrar egreso" onClose={onClose}
      primary={{ label: "Registrar egreso", onPress: submit, loading: saving, disabled: invalid && attempted, testID: "expense-form-submit" }}
      secondary={{ label: "Cancelar", onPress: onClose }}>
      <View style={{ gap: space[4] }}>
        {error ? <Banner tone="error" message={error} testID="expense-form-error" /> : null}
        <TextField label="Concepto" required testID="expense-form-concept" value={f.concept} onChangeText={set("concept")} onBlur={touch("concept")}
          errorText={show("concept")} maxLength={120} placeholder="Ej. Mantenimiento de elevador" />
        <Select label="Categoría" required testID="expense-form-category" value={f.category} placeholder="Elige una categoría"
          onChange={(v) => { set("category")(v); touch("category")(); }} errorText={show("category")}
          options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: expenseCategoryLabel(c) }))} />
        <TextField label="Proveedor (opcional)" testID="expense-form-provider" value={f.provider} onChangeText={set("provider")} maxLength={120} />
        <TextField label="Monto" kind="money" required testID="expense-form-amount" value={f.amount} onChangeText={set("amount")} onBlur={touch("amount")}
          errorText={show("amount")} />
        <DateField label="Fecha del pago" required testID="expense-form-date" value={f.date} max={today}
          onChange={(v) => { set("date")(v); touch("date")(); }} errorText={show("date")} />
        <Select label="Forma de pago" testID="expense-form-method" value={f.method} onChange={set("method")} options={EXPENSE_METHODS} />
        <TextField label="Notas (opcional)" kind="multiline" testID="expense-form-notes" value={f.notes} onChangeText={set("notes")} onBlur={touch("notes")}
          errorText={show("notes")} maxLength={500} helperText={`${f.notes.length}/500`} />
        <AttachmentField label="Comprobante (opcional)" testID="expense-receipt-pick" value={receipt} onChange={setReceipt}
          target={{ orgId, purpose: "expense-receipt", boardId }} disabledReason={canUseFiles ? null : OPERATOR_UPLOAD_FORBIDDEN} />
      </View>
    </Dialog>
  );
}
