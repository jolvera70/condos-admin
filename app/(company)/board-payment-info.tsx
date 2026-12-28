// app/(company)/board-payment-info.tsx
// S3-04 (D8): datos de pago del condominio. ADMINISTRADOR y SUPERADMIN capturan o cambian; SUPERVISOR solo lee.
// El backend valida y autoriza (manda); aquí se valida igual con lib/clabe.ts para orientar en línea.
import { useLocalSearchParams, useRouter } from "expo-router";
import Head from "expo-router/head";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { PayInstructions } from "../../components/PayInstructions";
import { bankForClabe, checkClabe, clabeMessage, last4, maskClabe, normalizeClabe } from "../../lib/clabe";
import { fieldError, getPaymentInfo, savePaymentInfo } from "../../lib/paymentInfo";
import { highestRoleInOrg } from "../../lib/rbac";
import { useApp } from "../../lib/store";
import type { PaymentInfo } from "../../lib/types/api";
import {
  Banner, Button, Card, Dialog, ErrorState, LoadingState, PageHeader, Screen, Skeleton, TextField,
  color, formatDate, formatDateTime, layout, space, type, useToast, webFocus,
} from "@/theme";
import { BoardForbidden } from "../../components/boards/useBoardScope";
import { OrgGateScreen, useActiveOrg } from "../../components/admin/useActiveOrg";

const URL_RE = /(https?:\/\/|www\.|\b[a-z0-9-]+(\.[a-z0-9-]+)*\.(com|mx|net|org|io|app|co|info|biz|me|ly|link|site|online|xyz|shop|store|page|dev|gob|edu)\b)/i;
const EXAMPLE_REFERENCE = "Torre A-302";

type Form = { clabe: string; confirm: string; bankName: string; accountHolder: string; instructions: string };
const empty: Form = { clabe: "", confirm: "", bankName: "", accountHolder: "", instructions: "" };
const fromInfo = (p: PaymentInfo | null): Form => p?.configured
  ? { clabe: p.clabe ?? "", confirm: "", bankName: p.bankName ?? "", accountHolder: p.accountHolder ?? "", instructions: p.instructions ?? "" }
  : empty;

export default function BoardPaymentInfoScreen() {
  const router = useRouter();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const isMobile = width < layout.breakpointMobile;
  const { me } = useApp();
  const { boardId, orgId: orgIdParam, boardName } = useLocalSearchParams<{ boardId?: string; orgId?: string; boardName?: string }>();
  // UI-SUPERADMIN (SA-REV-01): el superadmin usa la empresa activa (toma `?orgId=`) y sus migas; los demás roles, igual.
  const active = useActiveOrg();
  const gated = !!active.gate;
  const orgId = active.isSuperadmin ? active.orgId : String(orgIdParam ?? "");
  const role = highestRoleInOrg(me as any, orgId);
  const canEdit = role === "ADMINISTRADOR" || role === "SUPERADMIN";

  const [info, setInfo] = useState<PaymentInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [form, setForm] = useState<Form>(empty);
  const [bankEdited, setBankEdited] = useState(false);
  const [clabeTouched, setClabeTouched] = useState(false);
  const [serverErrors, setServerErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const load = useCallback(async () => {
    if (!boardId || gated) return;
    setLoading(true);
    setLoadError(false);
    try {
      const p = await getPaymentInfo(String(boardId));
      setInfo(p);
      setForm(fromInfo(p));
      // Banco "editado a mano" solo si no coincide con el sugerido por su CLABE; si no, se vuelve a sugerir al cambiarla.
      setBankEdited(!!p?.configured && p.bankName !== bankForClabe(p.clabe));
    } catch (e: any) {
      console.warn("[BoardPaymentInfo] falló cargar", e?.status ?? "");
      setLoadError(true);
      setForbidden(e?.status === 403); // S10-04 (ARQ-51)
    } finally {
      setLoading(false);
    }
  }, [boardId, gated]);

  useEffect(() => { load(); }, [load]);

  const set = (k: keyof Form, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setServerErrors((e) => ({ ...e, [k]: undefined }));
    setBanner(null);
  };

  const onClabeChange = (text: string) => {
    const digits = normalizeClabe(text);
    set("clabe", digits);
    if (digits.length === 18) setClabeTouched(true);
    if (!bankEdited) setForm((f) => ({ ...f, clabe: digits, bankName: bankForClabe(digits) ?? f.bankName }));
  };

  const clabeResult = checkClabe(form.clabe);
  const detectedBank = clabeResult === "VALID" ? bankForClabe(form.clabe) : null;
  const clabeError = serverErrors.clabe ?? (clabeTouched && clabeResult !== "VALID" ? clabeMessage(clabeResult) : undefined);
  const clabeChanged = !!info?.configured && form.clabe !== (info?.clabe ?? "");
  const confirmError = clabeChanged && form.confirm.length > 0 && normalizeClabe(form.confirm) !== form.clabe ? "Las CLABE no coinciden." : undefined;
  const bankError = serverErrors.bankName ?? (form.bankName.length > 0 && form.bankName.trim().length < 2 ? "Escribe el nombre del banco." : form.bankName.length > 120 ? "Máximo 120 caracteres." : undefined);
  const holderError = serverErrors.accountHolder ?? (form.accountHolder.length > 120 ? "Máximo 120 caracteres." : /[<>]/.test(form.accountHolder) ? "Sin los caracteres < y >." : undefined);
  const instrError = serverErrors.instructions ?? (form.instructions.length > 500 ? "Máximo 500 caracteres." : URL_RE.test(form.instructions) ? "Las instrucciones no pueden incluir enlaces." : undefined);

  const valid = clabeResult === "VALID" && !serverErrors.clabe
    && form.bankName.trim().length >= 2 && !bankError
    && form.accountHolder.trim().length >= 2 && !holderError
    && !instrError
    && (!clabeChanged || normalizeClabe(form.confirm) === form.clabe);

  const doSave = async () => {
    if (!boardId) return;
    setConfirmOpen(false);
    setSaving(true);
    setBanner(null);
    try {
      const saved = await savePaymentInfo(String(boardId), {
        clabe: form.clabe, bankName: form.bankName.trim(), accountHolder: form.accountHolder.trim(),
        instructions: form.instructions.trim() ? form.instructions.trim() : null,
      });
      setInfo(saved);
      setForm(fromInfo(saved));
      setBankEdited(!!saved?.configured && saved.bankName !== bankForClabe(saved.clabe));
      toast.show("Datos de pago guardados.");
    } catch (e: any) {
      if (e?.status === 403) {
        setBanner("No tienes permiso para cambiar los datos de pago de este condominio.");
      } else {
        const fe = fieldError(e);
        const field = fe?.field as keyof Form | undefined;
        if (fe?.message && field && ["clabe", "bankName", "accountHolder", "instructions"].includes(field)) {
          setServerErrors({ [field]: field === "clabe" ? "La CLABE no es válida. Revisa los 18 dígitos." : fe.message });
        } else {
          setBanner("No pudimos guardar los datos de pago. Revisa los campos e inténtalo de nuevo.");
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const onSave = () => (clabeChanged ? setConfirmOpen(true) : doSave());
  const onCancel = () => {
    setForm(fromInfo(info));
    setServerErrors({});
    setClabeTouched(false);
    setBanner(null);
  };

  const name = String(boardName ?? "Condominio");
  const crumbs = isMobile
    ? [...(active.crumbs ?? []), { label: `‹ ${name}`, onPress: () => router.back() }]
    : [...(active.crumbs ?? []), { label: "Condominios", onPress: () => router.push("/(company)/boards" as any) }, { label: name, onPress: () => router.back() }, { label: "Datos de pago" }];

  const recentChange = useMemo(() => info?.lastChange ?? null, [info]);

  const preview = (
    <Card testID="payment-info-preview" title="Así lo verán tus condóminos" padding="lg">
      <Text style={[type.caption, { color: color.text.muted }]}>
        Vista previa de la tarjeta «Cómo pagar». Cada unidad ve su propia referencia, por ejemplo «{EXAMPLE_REFERENCE}».
      </Text>
      <PayInstructions decorative bankName={form.bankName} accountHolder={form.accountHolder} clabe={form.clabe}
        reference={EXAMPLE_REFERENCE} referenceLabel="Referencia (cada unidad ve la suya)" instructions={form.instructions} />
    </Card>
  );

  const fields = (
    <Card title="Cuenta bancaria del condominio" padding="lg">
      {!canEdit && (
        <Banner testID="payment-info-readonly-banner" tone="info"
          message="Solo la administradora o el administrador de la empresa puede cambiar estos datos. Si algo está mal, pídele que lo corrija." />
      )}
      <TextField
        testID="payment-info-clabe"
        messageTestID="payment-info-clabe-msg"
        label="CLABE interbancaria"
        required={canEdit}
        disabled={!canEdit}
        tabularNums
        keyboardType="number-pad"
        placeholder="18 dígitos"
        value={maskClabe(form.clabe)}
        onChangeText={onClabeChange}
        onBlur={() => setClabeTouched(true)}
        maxLength={24}
        errorText={canEdit ? clabeError : undefined}
        successText={canEdit && clabeResult === "VALID" && !serverErrors.clabe ? `CLABE válida · Banco detectado: ${detectedBank}` : undefined}
      />
      {canEdit && clabeChanged && (
        <TextField
          testID="payment-info-clabe-confirm"
          label="Confirma la CLABE nueva"
          required
          tabularNums
          keyboardType="number-pad"
          placeholder="Escríbela otra vez"
          value={maskClabe(normalizeClabe(form.confirm))}
          onChangeText={(t) => set("confirm", normalizeClabe(t))}
          maxLength={24}
          errorText={confirmError}
          helperText="Para cambiar la cuenta a la que transfieren tus condóminos, escríbela dos veces."
        />
      )}
      <TextField
        testID="payment-info-bank"
        label="Banco"
        required={canEdit}
        disabled={!canEdit}
        value={form.bankName}
        onChangeText={(t) => { setBankEdited(true); set("bankName", t); }}
        maxLength={120}
        errorText={canEdit ? bankError : undefined}
        helperText={canEdit ? "Lo sugerimos a partir de la CLABE; puedes corregirlo." : undefined}
      />
      <TextField
        testID="payment-info-holder"
        label="Titular de la cuenta"
        required={canEdit}
        disabled={!canEdit}
        placeholder="Ej. Condominio Residencial Los Arcos A.C."
        value={form.accountHolder}
        onChangeText={(t) => set("accountHolder", t)}
        maxLength={120}
        errorText={canEdit ? holderError : undefined}
        helperText={canEdit ? "Tal como aparece en el banco. Tus condóminos lo verán al transferir." : undefined}
      />
      <View style={{ gap: space[1] }}>
        <TextField
          testID="payment-info-instructions"
          label="Instrucciones para tus condóminos (opcional)"
          kind="multiline"
          disabled={!canEdit}
          value={form.instructions}
          onChangeText={(t) => set("instructions", t)}
          maxLength={500}
          errorText={canEdit ? instrError : undefined}
          helperText={canEdit ? "Texto simple, sin enlaces." : undefined}
        />
        {canEdit && <Text style={[type.caption, { color: color.text.muted, textAlign: "right" }]}>{form.instructions.length} / 500</Text>}
      </View>
      {info?.configured && !!info.updatedAt && (
        <Text testID="payment-info-meta" style={[type.caption, { color: color.text.muted }]}>
          Última actualización: {formatDateTime(info.updatedAt)}
        </Text>
      )}
      {canEdit && (
        <View style={{ flexDirection: isMobile ? "column" : "row", justifyContent: "flex-end", gap: space[2], borderTopWidth: 1, borderTopColor: color.border.subtle, paddingTop: space[4] }}>
          {isMobile ? (
            <>
              <Button testID="payment-info-save" label="Guardar datos de pago" onPress={onSave} disabled={!valid} loading={saving} loadingLabel="Guardando…" fullWidth />
              <Button testID="payment-info-cancel" label="Cancelar" variant="ghost" onPress={onCancel} fullWidth />
            </>
          ) : (
            <>
              <Button testID="payment-info-cancel" label="Cancelar" variant="ghost" onPress={onCancel} />
              <Button testID="payment-info-save" label="Guardar datos de pago" onPress={onSave} disabled={!valid} loading={saving} loadingLabel="Guardando…" />
            </>
          )}
        </View>
      )}
    </Card>
  );

  if (active.gate) return <OrgGateScreen testID="board-payment-info" title="Datos de pago" active={active} />;

  return (
    <Screen>
      <Head><title>{`Datos de pago · ${name} · condomina`}</title></Head>
      <PageHeader breadcrumb={crumbs} title="Datos de pago" subtitle="La cuenta a la que tus condóminos transfieren sus cuotas." />
      {loading ? (
        <View style={{ flexDirection: isMobile ? "column" : "row", gap: space[6] }}>
          <View style={{ flex: 1.3 }}><Card padding="lg"><LoadingState variant="fields" rows={4} /></Card></View>
          <View style={{ flex: 1 }}><Card padding="lg"><Skeleton width="60%" height={20} /><Skeleton width="100%" height={180} /></Card></View>
        </View>
      ) : forbidden ? (
        <BoardForbidden />
      ) : loadError ? (
        <Card><ErrorState message="No pudimos cargar los datos de pago." onRetry={load} /></Card>
      ) : (
        <View style={{ gap: space[4] }}>
          {!!banner && <Banner testID="payment-info-error" tone="error" message={banner} />}
          {!!recentChange && (
            <Banner tone="warning" title="Cambio reciente de datos de pago"
              message={`La CLABE de ${name} cambió el ${formatDate(recentChange.at)}${recentChange.byName ? ` por ${recentChange.byName}` : ""}. Termina en ****${recentChange.last4}.`} />
          )}
          {canEdit && info && !info.configured && (
            <Banner tone="warning" message="Aún no has publicado datos de pago. Tus condóminos ven «Tu administración aún no ha publicado sus datos de pago» en su inicio." />
          )}
          <View style={{ flexDirection: isMobile ? "column" : "row", gap: space[6], alignItems: "flex-start" }}>
            <View style={{ flex: isMobile ? undefined : 1.3, width: isMobile ? "100%" : undefined }}>{fields}</View>
            <View style={{ flex: isMobile ? undefined : 1, width: isMobile ? "100%" : undefined }}>
              {isMobile ? (
                <View style={{ gap: space[2] }}>
                  <Pressable onPress={() => setPreviewOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: previewOpen }}
                    style={(s: any) => [{ minHeight: layout.minTouch, justifyContent: "center" }, webFocus(!!s.focused)]}>
                    <Text style={[type.label, { color: color.text.link }]}>{previewOpen ? "Ocultar vista previa" : "Ver cómo lo verán tus condóminos"}</Text>
                  </Pressable>
                  {previewOpen && preview}
                </View>
              ) : preview}
            </View>
          </View>
        </View>
      )}

      <Dialog
        testID="payment-info-confirm-dialog"
        visible={confirmOpen}
        title="¿Cambiar la CLABE del condominio?"
        onClose={() => setConfirmOpen(false)}
        secondary={{ label: "Cancelar", onPress: () => setConfirmOpen(false) }}
        primary={{ label: "Sí, cambiar CLABE", onPress: doSave, testID: "payment-info-confirm", loading: saving }}
      >
        <View style={{ gap: space[3] }}>
          <Text style={[type.body, { color: color.text.secondary }]}>
            Tus condóminos empezarán a transferir a la cuenta nueva en cuanto guardes. Verifica que sea correcta con el estado de cuenta del banco.
          </Text>
          <View style={{ backgroundColor: color.bg.sunken, borderRadius: 10, padding: space[3], gap: space[1] }}>
            <Text style={[type.body, { color: color.text.primary }]}>Anterior: {info?.bankName ?? "—"} · termina en {last4(info?.clabe)}</Text>
            <Text style={[type.bodyStrong, { color: color.text.primary }]}>Nueva: {form.bankName || "—"} · termina en {last4(form.clabe)}</Text>
          </View>
          <Text style={[type.caption, { color: color.text.muted }]}>
            El cambio queda registrado con tu nombre y la fecha, y se avisa a los administradores de tu empresa.
          </Text>
        </View>
      </Dialog>
    </Screen>
  );
}
