// app/(company)/board-billing.tsx
// S5-03 (S3-08, ARQ-30 + ARQ-37): "Cobranza" de un condominio con el sistema "Cantera e Índigo".
// Migas Condominios › {nombre} › Cobranza; acciones "Generar cargos" / "Registrar pago"; pestañas Cargos ·
// Pagos por conciliar (n) · Configuración de cuota; rechazo con motivo obligatorio (lo verá el condómino).
// ARQ-37: sin elementos interactivos anidados, sin desborde a 390 px, objetivos de 44 px y `chargeIds?.`.
import { useLocalSearchParams, useRouter } from "expo-router";
import Head from "expo-router/head";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system";
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import * as XLSX from "xlsx";
import {
  Banner, Button, Card, ChargeStatusBadge, DataTable, Dialog, EmptyState, ErrorState, LoadingState, MoneyText,
  PageHeader, ReconciliationBadge, Screen, Tabs, TextField,
  color, formatDate, formatMoney, layout, paymentMethodLabel, radius, space, type, useToast, webFocus,
} from "@/theme";
import { pickAndUploadFile } from "../../lib/attachments";
import { currentPeriod } from "../../lib/billingStats";
import { openFile } from "../../lib/files";
import { apiAuth } from "../../lib/api";
import { BoardForbidden } from "../../components/boards/useBoardScope";
import { OrgGateScreen, useActiveOrg } from "../../components/admin/useActiveOrg";
import { Role, highestRoleInOrg } from "../../lib/rbac";
import { useApp } from "../../lib/store";

type FeeFrequency = "MONTHLY" | "BIMONTHLY" | "QUARTERLY" | "ANNUAL";
type ChargeStatus = "PENDING" | "PARTIALLY_PAID" | "PAID" | "OVERDUE" | "CANCELLED";
type ReconciliationStatus = "PENDING" | "RECONCILED" | "REJECTED";
type PaymentMethod = "TRANSFER" | "CARD" | "CASH" | "OTHER";

type FeeSchedule = {
  id: string; name: string; amount: number; currency: string; frequency: FeeFrequency; dueDayOfPeriod: number; active: boolean;
};
type Unit = { id: string; identifier: string; status: "ACTIVE" | "INACTIVE" };
type Charge = {
  id: string; unitId?: string; concept: string; amount: number | string; paidAmount?: number | string; period?: string;
  dueDate?: string; status: ChargeStatus; type: "REGULAR" | "EXTRAORDINARY";
};
type Payment = {
  id: string; unitId?: string; amount: number | string; method: PaymentMethod; reconciliationStatus: ReconciliationStatus;
  chargeIds?: string[] | null; receiptFileId?: string | null; createdAt?: string; reportedAt?: string;
  reconciledAt?: string | null; rejectionReason?: string | null;
};
type AccountStatement = {
  unitId: string; totalCharged: number; totalPaid: number; balance: number; creditBalance?: number; charges: Charge[]; payments: Payment[];
};

type TabId = "charges" | "reconciliation" | "registered" | "schedule";
/** S11-07 (ARQ-71): pagos ya resueltos; su comprobante se puede abrir siempre. */
type RegisteredFilter = "RECONCILED" | "REJECTED";
const REGISTERED_FILTERS: { id: RegisteredFilter; label: string }[] = [
  { id: "RECONCILED", label: "Confirmados" }, { id: "REJECTED", label: "Rechazados" },
];
const REGISTERED_PAGE_SIZE = 20;
const TAB_IDS: TabId[] = ["charges", "reconciliation", "registered", "schedule"];
const isTabId = (t?: string): t is TabId => !!t && (TAB_IDS as string[]).includes(t);
type ChargeFilter = "ALL" | "OVERDUE" | "PENDING" | "PARTIALLY_PAID" | "PAID";
const CHARGE_FILTERS: { id: ChargeFilter; label: string }[] = [
  { id: "ALL", label: "Todos" }, { id: "OVERDUE", label: "Vencidos" }, { id: "PENDING", label: "Pendientes" },
  { id: "PARTIALLY_PAID", label: "Pago parcial" }, { id: "PAID", label: "Pagados" },
];
const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Mensaje seguro para el usuario: el `message` de un 400/409 del backend (texto nuestro); si no, el genérico. */
function serverMessage(e: any, fallback: string): string {
  if (e?.status === 400 || e?.status === 409) {
    try {
      const m = JSON.parse(String(e.message ?? ""))?.message;
      if (typeof m === "string" && m.trim()) return m;
    } catch (parseErr) {
      console.warn("[BoardBilling] respuesta de error sin JSON", parseErr);
    }
  }
  return fallback;
}

/** Chip de filtro / selección (44 px, rol y estado accesibles). */
function Chip({ label, selected, onPress, testID, role = "button" }: {
  label: string; selected: boolean; onPress: () => void; testID?: string; role?: "button" | "radio" | "checkbox";
}) {
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole={role as any}
      accessibilityState={role === "button" ? { selected } : { checked: selected }} aria-checked={role !== "button" ? selected : undefined}
      aria-pressed={role === "button" ? selected : undefined}
      style={(s: any) => [{
        minHeight: layout.minTouch, paddingHorizontal: space[4], justifyContent: "center", borderRadius: radius.pill, borderWidth: 1,
        borderColor: selected ? color.action.primary : color.border.control,
        backgroundColor: selected ? color.action.subtleBg : color.bg.surface,
      }, webFocus(!!s.focused)]}>
      <Text style={[type.label, { color: selected ? color.action.subtleText : color.text.secondary }]}>{label}</Text>
    </Pressable>
  );
}

/** Casilla de 44 px (rol checkbox). */
function Checkbox({ checked, onPress, label, testID }: { checked: boolean; onPress: () => void; label: string; testID?: string }) {
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="checkbox" accessibilityLabel={label}
      accessibilityState={{ checked }} aria-checked={checked}
      style={(s: any) => [{ width: layout.minTouch, height: layout.minTouch, alignItems: "center", justifyContent: "center", borderRadius: radius.md }, webFocus(!!s.focused)]}>
      <Ionicons name={checked ? "checkbox" : "square-outline"} size={22} color={checked ? color.action.primary : color.border.control} />
    </Pressable>
  );
}

export default function BoardBillingScreen() {
  const router = useRouter();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const isMobile = width < layout.breakpointMobile;
  const { me, token } = useApp();

  const { boardId, orgId: orgIdParam, boardName, tab: tabParam } = useLocalSearchParams<{
    boardId: string; orgId: string; boardName?: string; tab?: string;
  }>();
  // UI-SUPERADMIN (SA-REV-01): el superadmin trabaja con la empresa activa (que ya toma `?orgId=`), así el selector y
  // las migas dicen la empresa de la que se cobra. Los demás roles siguen igual: el orgId de la URL (el servidor valida).
  const active = useActiveOrg();
  const gated = !!active.gate;
  const orgId = active.isSuperadmin ? active.orgId : String(orgIdParam || "");
  const name = boardName ? String(boardName) : "Condominio";

  const myRole: Role = useMemo(() => highestRoleInOrg(me, orgId), [me, orgId]);
  const canManage = myRole === "ADMINISTRADOR" || myRole === "SUPERVISOR" || myRole === "SUPERADMIN";
  const canReconcile = canManage;

  const [tab, setTab] = useState<TabId>(isTabId(tabParam) ? tabParam : "charges");
  useEffect(() => {
    if (isTabId(tabParam)) setTab(tabParam);
  }, [tabParam]);

  /* ---------- Cuota (FeeSchedule) ---------- */
  const [schedules, setSchedules] = useState<FeeSchedule[]>([]);
  const [loadingSchedules, setLoadingSchedules] = useState(true);
  const [schedulesError, setSchedulesError] = useState(false);
  const [showCreateSchedule, setShowCreateSchedule] = useState(false);
  const [schName, setSchName] = useState("Cuota de mantenimiento mensual");
  const [schAmount, setSchAmount] = useState("");
  const [schDueDay, setSchDueDay] = useState("5");
  const [schError, setSchError] = useState<string | null>(null);

  // S10-04 (ARQ-51): un 403 en cualquiera de las cargas → "No tienes acceso a este condominio." sin "Reintentar"
  const [forbidden, setForbidden] = useState(false);
  const deny = (e: any) => { if (e?.status === 403) setForbidden(true); };

  const loadSchedules = useCallback(async () => {
    if (!boardId || !orgId) return;
    setLoadingSchedules(true);
    setSchedulesError(false);
    try {
      const raw = await apiAuth(`/billing/boards/${boardId}/schedules?orgId=${orgId}&size=50`, "GET");
      const list: any[] = Array.isArray(raw) ? raw : raw?.content ?? [];
      setSchedules(list);
    } catch (e: any) {
      console.warn("[BoardBilling] falló schedules", e?.status ?? "", e?.message ?? e);
      deny(e);
      setSchedulesError(true);
    } finally {
      setLoadingSchedules(false);
    }
  }, [boardId, orgId]);

  const createSchedule = async () => {
    const amount = parseFloat(schAmount);
    const dueDay = parseInt(schDueDay || "5", 10);
    if (!schName.trim() || !amount || amount <= 0) { setSchError("Escribe un nombre y un monto mayor a cero."); return; }
    if (!(dueDay >= 1 && dueDay <= 28)) { setSchError("El día de vencimiento va del 1 al 28."); return; }
    setSchError(null);
    try {
      await apiAuth(`/billing/boards/${boardId}/schedules?orgId=${orgId}`, "POST", {
        name: schName.trim(), amount, currency: "MXN", frequency: "MONTHLY" as FeeFrequency, dueDayOfPeriod: dueDay,
      });
      toast.show("Cuota configurada.");
      setShowCreateSchedule(false);
      setSchAmount("");
      await loadSchedules();
    } catch (e: any) {
      console.warn("[BoardBilling] falló crear cuota", e?.status ?? "", e?.message ?? e);
      setSchError(serverMessage(e, "No pudimos guardar la cuota. Inténtalo de nuevo."));
    }
  };

  /* ---------- Cargos del condominio ---------- */
  const [chargeFilter, setChargeFilter] = useState<ChargeFilter>("ALL");
  const [charges, setCharges] = useState<Charge[]>([]);
  const [loadingCharges, setLoadingCharges] = useState(true);
  const [chargesError, setChargesError] = useState(false);

  const loadCharges = useCallback(async () => {
    if (!boardId || !orgId) return;
    setLoadingCharges(true);
    setChargesError(false);
    try {
      const status = chargeFilter === "ALL" ? "" : `&status=${chargeFilter}`;
      const raw = await apiAuth(`/billing/charges?orgId=${orgId}&boardId=${boardId}${status}&size=200&sortBy=dueDate&dir=DESC`, "GET");
      const list: any[] = Array.isArray(raw) ? raw : raw?.content ?? [];
      setCharges(list);
    } catch (e: any) {
      console.warn("[BoardBilling] falló charges", e?.status ?? "", e?.message ?? e);
      deny(e);
      setChargesError(true);
    } finally {
      setLoadingCharges(false);
    }
  }, [boardId, orgId, chargeFilter]);

  /* ---------- Pagos por conciliar ---------- */
  const [pending, setPending] = useState<Payment[]>([]);
  const [pendingTotal, setPendingTotal] = useState<number | undefined>(undefined);
  const [loadingPending, setLoadingPending] = useState(true);
  const [pendingError, setPendingError] = useState(false);

  const loadPending = useCallback(async () => {
    if (!boardId || !orgId) return;
    setLoadingPending(true);
    setPendingError(false);
    try {
      const raw = await apiAuth(`/billing/payments?orgId=${orgId}&boardId=${boardId}&reconciliationStatus=PENDING&size=200&sortBy=createdAt&dir=ASC`, "GET");
      const list: any[] = Array.isArray(raw) ? raw : raw?.content ?? [];
      setPending(list);
      setPendingTotal(typeof raw?.totalElements === "number" ? raw.totalElements : list.length);
    } catch (e: any) {
      console.warn("[BoardBilling] falló payments", e?.status ?? "", e?.message ?? e);
      deny(e);
      setPendingError(true);
    } finally {
      setLoadingPending(false);
    }
  }, [boardId, orgId]);

  /* ---------- Pagos registrados (S11-07, ARQ-71) ---------- */
  const [registeredFilter, setRegisteredFilter] = useState<RegisteredFilter>("RECONCILED");
  const [registered, setRegistered] = useState<Payment[]>([]);
  const [registeredPage, setRegisteredPage] = useState(0);
  const [registeredTotal, setRegisteredTotal] = useState(0);
  const [registeredHasMore, setRegisteredHasMore] = useState(false);
  const [loadingRegistered, setLoadingRegistered] = useState(true);
  const [loadingMoreRegistered, setLoadingMoreRegistered] = useState(false);
  const [registeredError, setRegisteredError] = useState(false);

  const fetchRegistered = useCallback(async (status: RegisteredFilter, pageNo: number) => {
    const raw = await apiAuth(`/billing/payments?orgId=${orgId}&boardId=${boardId}&reconciliationStatus=${status}` +
      `&page=${pageNo}&size=${REGISTERED_PAGE_SIZE}&sortBy=reconciledAt&dir=DESC`, "GET");
    const list: Payment[] = Array.isArray(raw) ? raw : raw?.content ?? [];
    const total = typeof raw?.totalElements === "number" ? raw.totalElements : list.length;
    const pages = typeof raw?.totalPages === "number" ? raw.totalPages : 1;
    return { list, total, more: pageNo + 1 < pages };
  }, [boardId, orgId]);

  const loadRegistered = useCallback(async () => {
    if (!boardId || !orgId) return;
    setLoadingRegistered(true);
    setRegisteredError(false);
    try {
      const r = await fetchRegistered(registeredFilter, 0);
      setRegistered(r.list);
      setRegisteredTotal(r.total);
      setRegisteredHasMore(r.more);
      setRegisteredPage(0);
    } catch (e: any) {
      console.warn("[BoardBilling] falló pagos registrados", e?.status ?? "", e?.message ?? e);
      deny(e);
      setRegisteredError(true);
    } finally {
      setLoadingRegistered(false);
    }
  }, [fetchRegistered, registeredFilter, boardId, orgId]);

  const loadMoreRegistered = async () => {
    setLoadingMoreRegistered(true);
    try {
      const r = await fetchRegistered(registeredFilter, registeredPage + 1);
      setRegistered((prev) => [...prev, ...r.list]);
      setRegisteredTotal(r.total);
      setRegisteredHasMore(r.more);
      setRegisteredPage((n) => n + 1);
    } catch (e: any) {
      console.warn("[BoardBilling] falló cargar más pagos registrados", e?.status ?? "", e?.message ?? e);
      toast.show("No pudimos cargar más pagos.", "error");
    } finally {
      setLoadingMoreRegistered(false);
    }
  };

  useEffect(() => { if (tab === "registered") loadRegistered(); }, [tab, loadRegistered]);

  /* ---------- Unidades ---------- */
  const [units, setUnits] = useState<Unit[]>([]);
  const loadUnits = useCallback(async () => {
    if (!boardId || gated) return;
    try {
      const raw = await apiAuth(`/board/boards/${boardId}/units?size=200`, "GET");
      const list: any[] = Array.isArray(raw) ? raw : raw?.content ?? [];
      setUnits(list.map((u) => ({ id: String(u.id), identifier: u.identifier, status: u.status })));
    } catch (e: any) {
      console.warn("[BoardBilling] falló units", e?.status ?? "", e?.message ?? e);
      deny(e);
    }
  }, [boardId, gated]);
  const unitName = useCallback((id?: string) => units.find((u) => u.id === id)?.identifier ?? "Unidad", [units]);

  useEffect(() => { loadSchedules(); loadUnits(); loadPending(); }, [loadSchedules, loadUnits, loadPending]);
  useEffect(() => { loadCharges(); }, [loadCharges]);

  /* ---------- Generar cargos ---------- */
  const [generateOpen, setGenerateOpen] = useState(false);
  const [period, setPeriod] = useState(() => currentPeriod());
  const [generating, setGenerating] = useState(false);
  const periodValid = PERIOD_RE.test(period);

  const generateCharges = async () => {
    if (!periodValid) return;
    setGenerating(true);
    try {
      const created = await apiAuth(`/billing/charges/generate?orgId=${orgId}`, "POST", { boardId, period });
      const count = Array.isArray(created) ? created.length : 0;
      toast.show(count > 0 ? `Se generaron ${count} cargos de ${period}.` : `No había cargos nuevos que generar para ${period}.`);
      setGenerateOpen(false);
      await loadCharges();
    } catch (e: any) {
      console.warn("[BoardBilling] falló generar cargos", e?.status ?? "", e?.message ?? e);
      toast.show(serverMessage(e, "No pudimos generar los cargos. Inténtalo de nuevo."), "error");
    } finally {
      setGenerating(false);
    }
  };

  /* ---------- Registrar pago (por unidad) ---------- */
  const [registerOpen, setRegisterOpen] = useState(false);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [statement, setStatement] = useState<AccountStatement | null>(null);
  const [loadingStatement, setLoadingStatement] = useState(false);
  const [selectedChargeIds, setSelectedChargeIds] = useState<string[]>([]);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<PaymentMethod>("TRANSFER");
  const [payError, setPayError] = useState<string | null>(null);
  const [receiptFileId, setReceiptFileId] = useState<string | null>(null);
  const [receiptFileName, setReceiptFileName] = useState<string | null>(null);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);

  const loadStatement = useCallback(async (unitId: string) => {
    setLoadingStatement(true);
    try {
      const raw = await apiAuth(`/billing/account-statement?orgId=${orgId}&unitId=${unitId}`, "GET");
      setStatement(raw);
    } catch (e: any) {
      console.warn("[BoardBilling] falló estado de cuenta", e?.status ?? "", e?.message ?? e);
      setStatement(null);
    } finally {
      setLoadingStatement(false);
    }
  }, [orgId]);

  useEffect(() => { if (selectedUnitId) loadStatement(selectedUnitId); }, [selectedUnitId, loadStatement]);

  const resetPayForm = () => {
    setSelectedChargeIds([]); setPayAmount(""); setReceiptFileId(null); setReceiptFileName(null); setPayError(null);
  };

  // S2-04: la key la genera el servidor (POST /files, purpose=payment-receipt) y se valida contra el JWT.
  const pickAndUploadReceipt = async () => {
    if (!selectedUnitId) return;
    try {
      setUploadingReceipt(true);
      const uploaded = await pickAndUploadFile(
        { orgId: String(orgId), purpose: "payment-receipt", unitId: selectedUnitId },
        token,
        ["image/png", "image/jpeg", "image/webp", "application/pdf"]
      );
      if (!uploaded) return; // canceló el picker
      setReceiptFileId(uploaded.fileId);
      setReceiptFileName(uploaded.fileName);
    } catch (e: any) {
      console.warn("[BoardBilling] falló subir comprobante", e?.status ?? "", e?.message ?? e);
      toast.show("No pudimos subir el comprobante. Inténtalo de nuevo.", "error");
    } finally {
      setUploadingReceipt(false);
    }
  };

  const registerPayment = async () => {
    if (!selectedUnitId) return;
    const amount = parseFloat(payAmount);
    if (!amount || amount <= 0 || selectedChargeIds.length === 0) {
      setPayError("Selecciona al menos un cargo y escribe un monto mayor a cero.");
      return;
    }
    try {
      await apiAuth(`/billing/boards/${boardId}/payments?orgId=${orgId}`, "POST", {
        unitId: selectedUnitId, chargeIds: selectedChargeIds, amount, method: payMethod, receiptFileId: receiptFileId ?? undefined,
      });
      toast.show("Pago registrado. Queda pendiente de conciliar.");
      resetPayForm();
      await Promise.all([loadStatement(selectedUnitId), loadPending()]);
    } catch (e: any) {
      console.warn("[BoardBilling] falló registrar pago", e?.status ?? "", e?.message ?? e);
      setPayError(serverMessage(e, "No pudimos registrar el pago. Inténtalo de nuevo."));
    }
  };

  const viewReceipt = async (fileId: string) => {
    try {
      await openFile(fileId, token); // S2-04: descarga autenticada (lib/files.ts)
    } catch (e: any) {
      console.warn("[BoardBilling] falló abrir comprobante", e?.status ?? "", e?.message ?? e);
      toast.show("No pudimos abrir el comprobante.", "error");
    }
  };

  /* ---------- Conciliar / rechazar ---------- */
  const [selectedPaymentIds, setSelectedPaymentIds] = useState<string[]>([]);
  const [busyPaymentId, setBusyPaymentId] = useState<string | null>(null);
  const [bulkReconciling, setBulkReconciling] = useState(false);
  const [rejectIds, setRejectIds] = useState<string[] | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectError, setRejectError] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);

  const togglePaymentSelection = (id: string) =>
    setSelectedPaymentIds((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));

  const afterReconcile = async () => {
    setSelectedPaymentIds([]);
    await Promise.all([loadPending(), loadCharges(), selectedUnitId ? loadStatement(selectedUnitId) : Promise.resolve()]);
  };

  const confirmPayment = async (paymentId: string) => {
    setBusyPaymentId(paymentId);
    try {
      await apiAuth(`/billing/payments/${paymentId}/reconcile`, "POST", { approve: true });
      toast.show("Pago conciliado.");
      await afterReconcile();
    } catch (e: any) {
      console.warn("[BoardBilling] falló conciliar", e?.status ?? "", e?.message ?? e);
      toast.show(serverMessage(e, "No pudimos conciliar el pago. Inténtalo de nuevo."), "error");
    } finally {
      setBusyPaymentId(null);
    }
  };

  const bulkConfirm = async () => {
    if (selectedPaymentIds.length === 0) return;
    setBulkReconciling(true);
    try {
      const results = await apiAuth(`/billing/payments/reconcile-bulk?orgId=${orgId}`, "POST", { paymentIds: selectedPaymentIds, approve: true });
      const ok = Array.isArray(results) ? results.filter((r: any) => r.status === "OK").length : 0;
      const err = Array.isArray(results) ? results.length - ok : 0;
      toast.show(`${ok} ${ok === 1 ? "pago conciliado" : "pagos conciliados"}${err > 0 ? ` · ${err} con error` : ""}.`, err > 0 ? "warning" : "success");
      await afterReconcile();
    } catch (e: any) {
      console.warn("[BoardBilling] falló conciliar en lote", e?.status ?? "", e?.message ?? e);
      toast.show(serverMessage(e, "No pudimos conciliar los pagos. Inténtalo de nuevo."), "error");
    } finally {
      setBulkReconciling(false);
    }
  };

  const openReject = (ids: string[]) => { setRejectIds(ids); setRejectReason(""); setRejectError(null); };
  const closeReject = () => { if (!rejecting) setRejectIds(null); };

  const confirmReject = async () => {
    if (!rejectIds?.length) return;
    const reason = rejectReason.trim();
    if (reason.length < 3) { setRejectError("Escribe al menos 3 caracteres."); return; }
    setRejecting(true);
    setRejectError(null);
    try {
      if (rejectIds.length === 1) {
        await apiAuth(`/billing/payments/${rejectIds[0]}/reconcile`, "POST", { approve: false, reason });
        toast.show("Pago rechazado. El condómino verá el motivo.");
      } else {
        const results = await apiAuth(`/billing/payments/reconcile-bulk?orgId=${orgId}`, "POST", { paymentIds: rejectIds, approve: false, reason });
        const ok = Array.isArray(results) ? results.filter((r: any) => r.status === "OK").length : 0;
        const err = Array.isArray(results) ? results.length - ok : 0;
        toast.show(`${ok} ${ok === 1 ? "pago rechazado" : "pagos rechazados"}${err > 0 ? ` · ${err} con error` : ""}.`, err > 0 ? "warning" : "success");
      }
      setRejectIds(null);
      await afterReconcile();
    } catch (e: any) {
      console.warn("[BoardBilling] falló rechazar", e?.status ?? "", e?.message ?? e);
      setRejectError(serverMessage(e, "No pudimos rechazar el pago. Inténtalo de nuevo."));
    } finally {
      setRejecting(false);
    }
  };

  /* ---------- Importar pagos desde Excel/CSV (opción B) ---------- */
  type ImportRow = { unitIdentifier: string; amount: number; method: PaymentMethod };
  const [importRows, setImportRows] = useState<ImportRow[]>([]);
  const [importResults, setImportResults] = useState<any[] | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [importing, setImporting] = useState(false);

  const pickAndParseImportFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: [
          "text/csv",
          "application/vnd.ms-excel",
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        ],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.[0]) return;

      const f = res.assets[0];
      const b64 = await FileSystem.readAsStringAsync(f.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const wb = XLSX.read(b64, { type: "base64" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const raw: any[] = XLSX.utils.sheet_to_json(sheet, { defval: "" });

      // Espera columnas: Unidad (o unitIdentifier), Monto (o amount), Metodo (opcional)
      const parsed: ImportRow[] = raw
        .map((row) => {
          const unitIdentifier = String(
            row.Unidad ?? row.unidad ?? row.unitIdentifier ?? row.Unit ?? ""
          ).trim();
          const amount = parseFloat(
            String(row.Monto ?? row.monto ?? row.amount ?? row.Amount ?? "").replace(/,/g, "")
          );
          // S3-17: acepta el método en español (sin acentos ni mayúsculas) o el valor del backend.
          const methodRaw = String(row["Método"] ?? row.Metodo ?? row.metodo ?? row["método"] ?? row.method ?? "TRANSFER")
            .trim()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toUpperCase();
          const SPANISH: Record<string, PaymentMethod> = { TRANSFERENCIA: "TRANSFER", TARJETA: "CARD", EFECTIVO: "CASH", OTRO: "OTHER" };
          const method: PaymentMethod = SPANISH[methodRaw]
            ?? ((["TRANSFER", "CARD", "CASH", "OTHER"] as string[]).includes(methodRaw) ? (methodRaw as PaymentMethod) : "TRANSFER");
          return { unitIdentifier, amount, method };
        })
        .filter((r) => r.unitIdentifier && !isNaN(r.amount) && r.amount > 0);

      if (parsed.length === 0) {
        toast.show("No se encontraron filas válidas. Usa columnas «Unidad» y «Monto» (y opcionalmente «Método»).", "warning");
        return;
      }
      setImportRows(parsed);
      setImportResults(null);
    } catch (e: any) {
      console.warn("[BoardBilling] falló leer archivo de importación", e?.message ?? e);
      toast.show("No pudimos leer el archivo. Revisa que sea .xlsx o .csv.", "error");
    }
  };

  const confirmImport = async () => {
    if (importRows.length === 0) return;
    setImporting(true);
    try {
      const results = await apiAuth(
        `/billing/boards/${boardId}/payments/bulk-import?orgId=${orgId}`,
        "POST",
        { rows: importRows }
      );
      setImportResults(results);
      const okCount = Array.isArray(results) ? results.filter((r: any) => r.status === "OK").length : 0;
      toast.show(`Importación terminada: ${okCount} de ${importRows.length} pagos registrados.`);
      await loadPending();
    } catch (e: any) {
      console.warn("[BoardBilling] falló importar pagos", e?.status ?? "", e?.message ?? e);
      toast.show(serverMessage(e, "No pudimos importar los pagos. Inténtalo de nuevo."), "error");
    } finally {
      setImporting(false);
    }
  };


  const importCard = (
    <Card title="Importar pagos en lote (Excel/CSV)" testID="billing-import">
      <Text style={[type.body, { color: color.text.muted }]}>
        El archivo debe tener las columnas «Unidad» y «Monto» (opcional «Método»: Transferencia, Tarjeta, Efectivo u Otro).
        Cada fila cubre los cargos pendientes más antiguos de esa unidad hasta llegar al monto.
      </Text>
      {!showImport ? (
        <Button label="Importar desde archivo" variant="secondary" icon="cloud-upload-outline" onPress={() => setShowImport(true)} />
      ) : (
        <View style={{ gap: space[3] }}>
          <Button label="Elegir archivo (.xlsx o .csv)" variant="secondary" onPress={pickAndParseImportFile} />
          {importRows.length > 0 && (
            <View style={{ gap: space[1] }}>
              <Text style={[type.label, { color: color.text.primary }]}>{`Vista previa: ${importRows.length} ${importRows.length === 1 ? "fila" : "filas"}`}</Text>
              {importRows.slice(0, 10).map((r, i) => (
                <Text key={i} style={[type.caption, { color: color.text.muted }]}>{`${r.unitIdentifier} · ${formatMoney(r.amount)} · ${paymentMethodLabel(r.method)}`}</Text>
              ))}
              {importRows.length > 10 && <Text style={[type.caption, { color: color.text.muted }]}>{`… y ${importRows.length - 10} más`}</Text>}
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
                <Button label={`Importar ${importRows.length}`} onPress={confirmImport} loading={importing} loadingLabel="Importando…" />
                <Button label="Cancelar" variant="ghost" onPress={() => { setImportRows([]); setImportResults(null); setShowImport(false); }} />
              </View>
            </View>
          )}
          {importResults && (
            <View style={{ gap: space[1] }}>
              <Text style={[type.label, { color: color.text.primary }]}>Resultado</Text>
              {importResults.map((r: any, i: number) => (
                <View key={i} style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: space[2] }}>
                  <Text style={[type.caption, { color: color.text.muted }]}>{r.reference}</Text>
                  <Text style={[type.caption, { color: r.status === "OK" ? color.feedback.success.fg : color.feedback.error.fg }]}>
                    {r.status === "OK" ? `Aplicado: ${r.message}` : `Error: ${r.message}`}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>
      )}
    </Card>
  );


  /* ================= Render ================= */
  const noSchedule = !loadingSchedules && !schedulesError && schedules.length === 0;
  const crumbs = [
    ...(active.crumbs ?? []),
    { label: "Condominios", onPress: () => router.push("/(company)/boards") },
    { label: name },
    { label: "Cobranza" },
  ];

  const headerActions = (
    <>
      {canManage && (
        <Button testID="billing-generate-btn" label="Generar cargos" icon="add-circle-outline"
          onPress={() => { setPeriod(currentPeriod()); setGenerateOpen(true); }} disabled={loadingSchedules || schedules.length === 0} />
      )}
      {canManage && (
        <Button testID="billing-register-open" label="Registrar pago" variant="secondary" icon="cash-outline"
          onPress={() => { setRegisterOpen(true); setTab("charges"); }} />
      )}
    </>
  );

  /* ---------- Pestaña Cargos ---------- */
  const chargesTab = noSchedule ? (
    <Card>
      <EmptyState testID="billing-empty-schedule" icon="calendar-outline" title="Aún no hay cuota configurada"
        description="Configura la cuota de mantenimiento para empezar a cobrar."
        action={canManage ? { label: "Configurar cuota", onPress: () => { setTab("schedule"); setShowCreateSchedule(true); } } : undefined} />
    </Card>
  ) : (
    <Card padding="none" testID="billing-charges">
      <View role="group" aria-label="Filtrar por estado" style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2], padding: space[4] }}>
        {CHARGE_FILTERS.map((f) => (
          <Chip key={f.id} testID={`billing-filter-${f.id}`} label={f.label} selected={chargeFilter === f.id} onPress={() => setChargeFilter(f.id)} />
        ))}
      </View>
      {loadingCharges ? <View style={{ padding: space[4] }}><LoadingState variant="list" rows={4} /></View> : chargesError ? (
        <ErrorState compact message="No pudimos cargar los cargos." onRetry={loadCharges} />
      ) : charges.length === 0 ? (
        <EmptyState compact testID="billing-charges-empty" icon="receipt-outline"
          title={chargeFilter === "ALL" ? "Todavía no hay cargos" : "No hay cargos con este estado"}
          description={chargeFilter === "ALL" ? "Usa «Generar cargos» para crear los cargos del mes." : undefined} />
      ) : (
        <DataTable<Charge>
          testID="billing-charges-table"
          accessibilityLabel="Cargos del condominio"
          rows={charges}
          rowKey={(c) => c.id}
          columns={[
            { key: "unit", header: "Unidad", render: (c) => unitName(c.unitId) },
            { key: "concept", header: "Concepto", flex: 2, render: (c) => (
              <Text numberOfLines={2} style={[type.body, { color: color.text.primary }]}>{c.concept}</Text>
            ) },
            { key: "due", header: "Vence", render: (c) => (c.dueDate ? formatDate(c.dueDate) : "Sin fecha") },
            { key: "amount", header: "Monto", align: "right", render: (c) => <MoneyText amount={c.amount} /> },
            { key: "paid", header: "Pagado", align: "right", render: (c) => <MoneyText amount={c.paidAmount ?? 0} tone="muted" /> },
            { key: "status", header: "Estado", render: (c) => <ChargeStatusBadge status={c.status} /> },
          ]}
          mobileRow={(c) => ({
            title: `${unitName(c.unitId)} · ${c.concept}`,
            subtitle: c.dueDate ? `Vence ${formatDate(c.dueDate)}` : undefined,
            trailing: <MoneyText amount={c.amount} />,
            trailingSub: <ChargeStatusBadge status={c.status} />,
          })}
        />
      )}
    </Card>
  );

  /* ---------- Pestaña Pagos por conciliar ---------- */
  const reconciliationTab = (
    <Card padding="none" testID="billing-reconciliation">
      {canReconcile && pending.length > 0 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space[2], padding: space[4], borderBottomWidth: 1, borderBottomColor: color.border.subtle }}>
          <Text style={[type.label, { color: color.text.secondary, marginRight: space[2] }]}>
            {selectedPaymentIds.length > 0 ? `${selectedPaymentIds.length} seleccionado${selectedPaymentIds.length === 1 ? "" : "s"}` : "Selecciona pagos para procesarlos juntos"}
          </Text>
          <Button label="Seleccionar todos" variant="ghost" onPress={() => setSelectedPaymentIds(pending.map((p) => p.id))} testID="billing-select-all" />
          {selectedPaymentIds.length > 0 && (
            <>
              <Button label="Confirmar seleccionados" variant="secondary" loading={bulkReconciling} onPress={bulkConfirm} testID="billing-bulk-confirm" />
              <Button label="Rechazar seleccionados" variant="ghost" tone="danger" onPress={() => openReject(selectedPaymentIds)} testID="billing-bulk-reject" />
            </>
          )}
        </View>
      )}
      {loadingPending ? <View style={{ padding: space[4] }}><LoadingState variant="list" rows={3} /></View> : pendingError ? (
        <ErrorState compact message="No pudimos cargar los pagos por conciliar." onRetry={loadPending} />
      ) : pending.length === 0 ? (
        <EmptyState compact testID="billing-reconciliation-empty" icon="checkmark-done-outline" title="No hay pagos por conciliar" />
      ) : (
        <View role="list" aria-label="Pagos por conciliar">
          {pending.map((p, i) => {
            const covered = p.chargeIds?.length ?? 0;
            return (
              <View key={p.id} role="listitem" testID={`billing-payment-${p.id}`}
                style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space[3], paddingVertical: space[3], paddingHorizontal: space[4], borderBottomWidth: i === pending.length - 1 ? 0 : 1, borderBottomColor: color.border.subtle }}>
                {canReconcile && (
                  <Checkbox checked={selectedPaymentIds.includes(p.id)} onPress={() => togglePaymentSelection(p.id)}
                    label={`Seleccionar pago de ${unitName(p.unitId)}`} testID={`billing-payment-select-${p.id}`} />
                )}
                <View style={{ flex: 1, minWidth: 160, gap: 2 }}>
                  <Text style={[type.bodyStrong, { color: color.text.primary }]}>{unitName(p.unitId)}</Text>
                  <Text style={[type.caption, { color: color.text.muted }]}>
                    {`${paymentMethodLabel(p.method)} · ${formatDate(p.reportedAt ?? p.createdAt)} · cubre ${covered} ${covered === 1 ? "cargo" : "cargos"}`}
                  </Text>
                </View>
                <View style={{ alignItems: "flex-end", gap: 4 }}>
                  <MoneyText amount={p.amount} />
                  <ReconciliationBadge status={p.reconciliationStatus} />
                </View>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2], justifyContent: "flex-end", width: isMobile ? "100%" : undefined }}>
                  {!!p.receiptFileId && (
                    <Button label="Ver comprobante" variant="ghost" icon="document-attach-outline" onPress={() => viewReceipt(p.receiptFileId!)} />
                  )}
                  {canReconcile && (
                    <>
                      <Button testID={`billing-confirm-${p.id}`} label="Confirmar" variant="secondary" loading={busyPaymentId === p.id} onPress={() => confirmPayment(p.id)} />
                      <Button testID={`billing-reject-${p.id}`} label="Rechazar" variant="ghost" tone="danger" onPress={() => openReject([p.id])} />
                    </>
                  )}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </Card>
  );

  /* ---------- Pestaña Pagos registrados (S11-07, ARQ-71) ---------- */
  const registeredTab = (
    <Card padding="none" testID="billing-registered">
      <View role="group" aria-label="Estado del pago"
        style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2], padding: space[4], borderBottomWidth: 1, borderBottomColor: color.border.subtle }}>
        {REGISTERED_FILTERS.map((f) => (
          <Chip key={f.id} label={f.label} selected={registeredFilter === f.id} onPress={() => setRegisteredFilter(f.id)}
            testID={`billing-registered-filter-${f.id}`} />
        ))}
      </View>
      {loadingRegistered ? <View style={{ padding: space[4] }}><LoadingState variant="list" rows={3} /></View> : registeredError ? (
        <ErrorState compact message="No pudimos cargar los pagos registrados." onRetry={loadRegistered} />
      ) : registered.length === 0 ? (
        <EmptyState compact testID="billing-registered-empty" icon="receipt-outline"
          title={registeredFilter === "RECONCILED" ? "Todavía no hay pagos confirmados" : "No hay pagos rechazados"} />
      ) : (
        <View role="list" aria-label="Pagos registrados">
          {registered.map((p, i) => (
            <View key={p.id} role="listitem" testID={`billing-registered-${p.id}`}
              style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space[3], paddingVertical: space[3], paddingHorizontal: space[4], borderBottomWidth: i === registered.length - 1 ? 0 : 1, borderBottomColor: color.border.subtle }}>
              <View style={{ flex: 1, minWidth: 160, gap: 2 }}>
                <Text style={[type.bodyStrong, { color: color.text.primary }]}>{unitName(p.unitId)}</Text>
                <Text style={[type.caption, { color: color.text.muted }]}>
                  {`${paymentMethodLabel(p.method)} · reportado el ${formatDate(p.reportedAt ?? p.createdAt)}` +
                    (p.reconciledAt ? ` · ${p.reconciliationStatus === "REJECTED" ? "rechazado" : "confirmado"} el ${formatDate(p.reconciledAt)}` : "")}
                </Text>
                {p.reconciliationStatus === "REJECTED" && !!p.rejectionReason && (
                  <Text style={[type.caption, { color: color.text.secondary }]}>{`Motivo: ${p.rejectionReason}`}</Text>
                )}
              </View>
              <View style={{ alignItems: "flex-end", gap: 4 }}>
                <MoneyText amount={p.amount} />
                <ReconciliationBadge status={p.reconciliationStatus} />
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2], justifyContent: "flex-end", width: isMobile ? "100%" : undefined }}>
                {p.receiptFileId ? (
                  <Button testID={`billing-registered-receipt-${p.id}`} label="Ver comprobante" variant="ghost" icon="document-attach-outline"
                    onPress={() => viewReceipt(p.receiptFileId!)} />
                ) : (
                  <Text style={[type.caption, { color: color.text.muted }]}>Sin comprobante</Text>
                )}
              </View>
            </View>
          ))}
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: space[2], padding: space[4], borderTopWidth: 1, borderTopColor: color.border.subtle }}>
            <Text testID="billing-registered-count" style={[type.caption, { color: color.text.muted }]}>
              {`Mostrando ${registered.length} de ${registeredTotal}`}
            </Text>
            {registeredHasMore && (
              <Button testID="billing-registered-more" variant="secondary" label="Cargar más" loading={loadingMoreRegistered}
                loadingLabel="Cargando…" onPress={loadMoreRegistered} fullWidth={isMobile} />
            )}
          </View>
        </View>
      )}
    </Card>
  );

  /* ---------- Pestaña Configuración de cuota ---------- */
  const scheduleTab = (
    <View style={{ gap: space[4] }}>
      {/* S3-01 (D7): ayuda sobre el primer cobro automático */}
      <Banner tone="info" testID="fee-schedule-d7-help"
        message="Si das de alta la cuota después del día de pago, el primer cobro automático será el mes siguiente. Para cobrar este mes usa «Generar cargos»." />
      <Card title="Cuota de mantenimiento" testID="billing-schedules">
        {loadingSchedules ? <LoadingState variant="list" rows={1} /> : schedulesError ? (
          <ErrorState compact message="No pudimos cargar la cuota." onRetry={loadSchedules} />
        ) : schedules.length === 0 ? (
          <Text style={[type.body, { color: color.text.muted }]}>Todavía no hay ninguna cuota configurada para este condominio.</Text>
        ) : (
          schedules.map((s, i) => (
            <View key={s.id} style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: space[2], paddingVertical: space[2], borderBottomWidth: i === schedules.length - 1 ? 0 : 1, borderBottomColor: color.border.subtle }}>
              <View style={{ flexShrink: 1 }}>
                <Text style={[type.bodyStrong, { color: color.text.primary }]}>{s.name}</Text>
                <Text style={[type.caption, { color: color.text.muted }]}>{`${s.frequency === "MONTHLY" ? "Mensual" : "Periódica"} · vence el día ${s.dueDayOfPeriod}`}</Text>
              </View>
              <MoneyText amount={s.amount} />
            </View>
          ))
        )}
        {canManage && !showCreateSchedule && (
          <Button testID="billing-schedule-new" label="Configurar cuota" variant="secondary" icon="add" onPress={() => setShowCreateSchedule(true)} />
        )}
        {canManage && showCreateSchedule && (
          <View style={{ gap: space[3] }}>
            <TextField label="Nombre" value={schName} onChangeText={setSchName} required />
            <TextField label="Monto por unidad" kind="money" value={schAmount} onChangeText={setSchAmount} placeholder="1500" required tabularNums />
            <TextField label="Día de vencimiento (1 a 28)" value={schDueDay} onChangeText={setSchDueDay} keyboardType="numeric" errorText={schError ?? undefined} />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
              <Button testID="billing-schedule-save" label="Guardar cuota" onPress={createSchedule} />
              <Button label="Cancelar" variant="ghost" onPress={() => { setShowCreateSchedule(false); setSchError(null); }} />
            </View>
          </View>
        )}
      </Card>
      {canManage && importCard}
    </View>
  );

  /* ---------- Registrar pago (panel) ---------- */
  const unpaid = (statement?.charges ?? []).filter((c) => c.status !== "PAID" && c.status !== "CANCELLED");
  const registerCard = registerOpen && canManage ? (
    <Card title="Registrar pago" testID="billing-register" action={{ label: "Cerrar", onPress: () => { setRegisterOpen(false); setSelectedUnitId(null); setStatement(null); resetPayForm(); } }}>
      <Text style={[type.label, { color: color.text.secondary }]}>Unidad</Text>
      <View role="radiogroup" aria-label="Unidad" style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
        {units.map((u) => (
          <Chip key={u.id} role="radio" label={u.identifier} selected={selectedUnitId === u.id}
            onPress={() => { setSelectedUnitId(u.id); resetPayForm(); }} testID={`billing-unit-${u.id}`} />
        ))}
        {units.length === 0 && <Text style={[type.body, { color: color.text.muted }]}>No hay unidades registradas en este condominio todavía.</Text>}
      </View>
      {selectedUnitId && (loadingStatement ? <LoadingState variant="list" rows={2} /> : !statement ? (
        <ErrorState compact message="No pudimos cargar el estado de cuenta." onRetry={() => loadStatement(selectedUnitId)} />
      ) : (
        <View style={{ gap: space[3] }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[6] }}>
            <View><Text style={[type.caption, { color: color.text.muted }]}>Saldo</Text><MoneyText amount={statement.balance} tone={statement.balance > 0 ? "debt" : "default"} style={{ textAlign: "left" }} /></View>
            {!!statement.creditBalance && statement.creditBalance > 0 && (
              <View><Text style={[type.caption, { color: color.text.muted }]}>A favor</Text><MoneyText amount={statement.creditBalance} tone="credit" style={{ textAlign: "left" }} /></View>
            )}
          </View>
          <Text style={[type.label, { color: color.text.secondary }]}>Cargos que cubre el pago</Text>
          {unpaid.length === 0 ? (
            <Text style={[type.body, { color: color.text.muted }]}>Esta unidad no tiene cargos por pagar.</Text>
          ) : unpaid.map((c) => (
            <View key={c.id} style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
              <Checkbox checked={selectedChargeIds.includes(c.id)} label={`${c.concept}, ${formatMoney(c.amount)}`} testID={`billing-charge-select-${c.id}`}
                onPress={() => setSelectedChargeIds((prev) => (prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]))} />
              <Text style={[type.body, { color: color.text.primary, flex: 1 }]} numberOfLines={2}>{c.concept}</Text>
              <MoneyText amount={c.amount} />
              <ChargeStatusBadge status={c.status} />
            </View>
          ))}
          <TextField label="Monto pagado" kind="money" value={payAmount} onChangeText={setPayAmount} tabularNums required />
          <Text style={[type.label, { color: color.text.secondary }]}>Método</Text>
          <View role="radiogroup" aria-label="Método de pago" style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
            {(["TRANSFER", "CARD", "CASH", "OTHER"] as PaymentMethod[]).map((m) => (
              <Chip key={m} role="radio" testID={`billing-method-${m}`} label={paymentMethodLabel(m)} selected={payMethod === m} onPress={() => setPayMethod(m)} />
            ))}
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space[2] }}>
            <Button variant="ghost" icon="attach-outline" onPress={pickAndUploadReceipt} loading={uploadingReceipt} loadingLabel="Subiendo…"
              label={receiptFileId ? "Cambiar comprobante" : "Adjuntar comprobante (opcional)"} />
            {!!receiptFileName && <Text style={[type.caption, { color: color.feedback.success.fg }]} numberOfLines={1}>{`Adjunto: ${receiptFileName}`}</Text>}
          </View>
          {!!payError && <Text accessibilityRole="alert" style={[type.caption, { color: color.feedback.error.fg }]}>{payError}</Text>}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
            <Button testID="billing-pay-confirm" label="Confirmar pago" onPress={registerPayment} />
            <Button label="Cancelar" variant="ghost" onPress={resetPayForm} />
          </View>
        </View>
      ))}
    </Card>
  ) : null;

  if (active.gate) return <OrgGateScreen testID="board-billing" title="Cobranza" active={active} />;

  return (
    <Screen testID="board-billing">
      <Head><title>{`Cobranza · ${name} · condomina`}</title></Head>
      <PageHeader breadcrumb={crumbs} title="Cobranza" subtitle={name} actions={headerActions} />

      {forbidden ? <BoardForbidden /> : (
      <View style={{ gap: space[4] }}>
        {registerCard}
        <Tabs<TabId>
          value={tab}
          onChange={setTab}
          items={[
            { value: "charges", label: "Cargos", testID: "billing-tab-charges" },
            { value: "reconciliation", label: "Pagos por conciliar", count: pendingTotal, testID: "billing-tab-reconciliation" },
            { value: "registered", label: "Pagos registrados", testID: "billing-tab-registered" },
            { value: "schedule", label: "Configuración de cuota", testID: "billing-tab-schedule" },
          ]}
        />
        {tab === "charges" ? chargesTab : tab === "reconciliation" ? reconciliationTab : tab === "registered" ? registeredTab : scheduleTab}
      </View>
      )}

      <Dialog visible={generateOpen} title="Generar cargos" onClose={() => !generating && setGenerateOpen(false)} testID="generate-dialog"
        secondary={{ label: "Cancelar", onPress: () => setGenerateOpen(false) }}
        primary={{ label: "Generar cargos", onPress: generateCharges, loading: generating, disabled: !periodValid, testID: "generate-confirm" }}>
        <View style={{ gap: space[3] }}>
          <Text style={[type.body, { color: color.text.secondary }]}>
            Crea el cargo del periodo para todas las unidades activas, con la cuota configurada. Si ya se generó, no se duplica.
          </Text>
          <TextField label="Periodo (AAAA-MM)" value={period} onChangeText={setPeriod} testID="generate-period"
            errorText={periodValid ? undefined : "Usa el formato AAAA-MM, por ejemplo 2026-12."} />
        </View>
      </Dialog>

      <Dialog visible={!!rejectIds} destructive title={rejectIds && rejectIds.length > 1 ? `¿Rechazar ${rejectIds.length} pagos?` : "¿Rechazar este pago?"}
        onClose={closeReject} testID="reject-dialog"
        secondary={{ label: "Cancelar", onPress: closeReject, testID: "reject-cancel" }}
        primary={{ label: rejectIds && rejectIds.length > 1 ? "Rechazar pagos" : "Rechazar pago", onPress: confirmReject, loading: rejecting,
          disabled: rejectReason.trim().length === 0, testID: "reject-confirm" }}>
        <View style={{ gap: space[3] }}>
          <Text style={[type.body, { color: color.text.secondary }]}>El pago no se aplicará a los cargos. Explica por qué para que el condómino pueda corregirlo.</Text>
          <TextField label="Motivo (lo verá el condómino)" kind="multiline" required value={rejectReason} onChangeText={(t) => { setRejectReason(t); setRejectError(null); }}
            maxLength={300} testID="reject-reason" helperText={`${rejectReason.length}/300 · Texto sin enlaces`}
            errorText={rejectError ?? undefined} multiline />
        </View>
      </Dialog>
    </Screen>
  );
}
