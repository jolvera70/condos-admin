// components/admin/useTenantActions.tsx — UI-SUPERADMIN (§3.3–3.6): acciones sobre una empresa, compartidas por Inicio
// y Empresas: entrar a sus secciones (fija la empresa activa), crear y editar, invitar a su administrador, suspender,
// reactivar, archivar y activar. Suspender y archivar piden confirmación; nunca se usa DELETE /tenant (SA-D3).
// SA-D4: mientras no exista SA-BE-1, los Dialogs dicen que suspender o archivar todavía no bloquea el acceso.
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { Text, View } from "react-native";
import { Dialog, color, space, type, useToast, type MenuItem } from "@/theme";
import { InviteDialog } from "../people/InviteDialog";
import { apiAuth } from "../../lib/api";
import type { TenantVm } from "../../lib/platform";
import type { Role } from "../../lib/rbac";
import { usePlatformStore } from "./platformStore";
import { TenantFormDialog } from "./TenantFormDialog";

/** SA-D4 / SA-BE-1: se quita cuando el servidor bloquee el acceso de las empresas suspendidas o archivadas. */
export const TENANT_ACCESS_NOTE = "Por ahora esto no bloquea el acceso de su personal ni de sus condóminos.";

type Target = { id: string; name: string; email: string };
/** Constante: InviteDialog reinicia el formulario cuando cambia `roles`. */
const ADMIN_ROLES: Role[] = ["ADMINISTRADOR"];

export function useTenantActions({ rows, onUsersChanged }: { rows: TenantVm[]; onUsersChanged: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const loadTenants = usePlatformStore((s) => s.loadTenants);
  const setActiveOrg = usePlatformStore((s) => s.setActiveOrg);
  const activeOrgId = usePlatformStore((s) => s.orgId);
  const forgetActiveOrg = usePlatformStore((s) => s.forgetActiveOrg);

  const [form, setForm] = useState<{ tenant: TenantVm | null } | null>(null);
  const [inviting, setInviting] = useState<Target | null>(null);
  const [confirm, setConfirm] = useState<{ tenant: TenantVm; kind: "suspend" | "archive" } | null>(null);
  const [busy, setBusy] = useState(false);

  const enter = (t: { id: string; name: string }, pathname = "/(company)", extra: Record<string, string> = {}) => {
    setActiveOrg(t.id, t.name);
    router.push({ pathname, params: { ...extra, orgId: t.id } } as any);
  };

  const setStatus = async (t: TenantVm, status: "ACTIVE" | "SUSPENDED" | "ARCHIVED", ok: string, fail: string) => {
    try {
      await apiAuth(`/tenant/${encodeURIComponent(t.id)}/status?status=${status}`, "PATCH");
      if (status === "ARCHIVED" && activeOrgId === t.id) forgetActiveOrg();
      toast.show(ok);
      loadTenants(true);
      return true;
    } catch (e: any) {
      console.warn("[Tenants] falló cambiar estado", status, e?.status ?? "");
      toast.show(fail, "error");
      return false;
    }
  };

  const runConfirm = async () => {
    if (!confirm || busy) return;
    setBusy(true);
    const { tenant, kind } = confirm;
    const done = kind === "suspend"
      ? await setStatus(tenant, "SUSPENDED", "Empresa marcada como suspendida", "No pudimos marcar la empresa como suspendida.")
      : await setStatus(tenant, "ARCHIVED", "Empresa marcada como archivada", "No pudimos marcar la empresa como archivada.");
    setBusy(false);
    if (done) setConfirm(null);
  };

  const menuItems = (t: TenantVm, close: (fn: () => void) => () => void): MenuItem[] => {
    const items: MenuItem[] = [];
    if (t.status !== "ARCHIVED") {
      items.push(
        { label: "Entrar a la empresa", icon: "enter-outline", testID: `tenant-go-home-${t.id}`, onPress: close(() => enter(t)) },
        { label: "Condominios", icon: "business-outline", testID: `tenant-go-boards-${t.id}`, onPress: close(() => enter(t, "/(company)/boards")) },
        { label: "Usuarios", icon: "people-outline", testID: `tenant-go-users-${t.id}`, onPress: close(() => enter(t, "/(company)/users")) },
        { label: "Reportes", icon: "bar-chart-outline", testID: `tenant-go-reports-${t.id}`, onPress: close(() => enter(t, "/(company)/reports")) },
        { label: "Invitar administrador", icon: "person-add-outline", testID: `tenant-invite-admin-${t.id}`, onPress: close(() => setInviting(t)) },
        { label: "Editar datos", icon: "create-outline", testID: `tenant-edit-${t.id}`, onPress: close(() => setForm({ tenant: t })) },
      );
      // SA-REV-04 (decisión de Jorge, SA-D4): hasta SA-BE-1 la acción solo marca; vuelve a "Suspender" cuando bloquee.
      if (t.status === "ACTIVE") items.push({ label: "Marcar como suspendida (no bloquea el acceso)", icon: "pause-circle-outline", testID: `tenant-suspend-${t.id}`, onPress: close(() => setConfirm({ tenant: t, kind: "suspend" })) });
      else items.push({ label: "Reactivar", icon: "play-circle-outline", testID: `tenant-reactivate-${t.id}`,
        onPress: close(() => { setStatus(t, "ACTIVE", "Empresa reactivada", "No pudimos reactivar la empresa."); }) });
      items.push({ label: "Marcar como archivada (no bloquea el acceso)", icon: "archive-outline", tone: "danger", testID: `tenant-archive-${t.id}`, onPress: close(() => setConfirm({ tenant: t, kind: "archive" })) });
    } else {
      items.push({ label: "Activar", icon: "refresh-outline", testID: `tenant-activate-${t.id}`,
        onPress: close(() => { setStatus(t, "ACTIVE", "Empresa activada", "No pudimos activar la empresa."); }) });
    }
    return items;
  };

  const copy = confirm?.kind === "suspend" ? {
    testID: "tenant-suspend-dialog", title: `¿Marcar ${confirm.tenant.name} como suspendida?`, cta: "Marcar como suspendida",
    body: "La empresa quedará marcada como suspendida en condomina.",
  } : {
    testID: "tenant-archive-dialog", title: confirm ? `¿Marcar ${confirm.tenant.name} como archivada?` : "", cta: "Marcar como archivada",
    body: "Dejará de aparecer en Empresas activas y en el selector de empresa. Sus condominios, cobranza y personas no se borran, y puedes activarla de nuevo desde Archivadas.",
  };

  const dialogs = (
    <>
      <TenantFormDialog visible={!!form} tenant={form?.tenant ?? null} tenants={rows} onClose={() => setForm(null)}
        onSaved={(kind) => {
          if (kind === "created") toast.show("Empresa creada");
          else { setForm(null); toast.show("Cambios guardados"); }
          loadTenants(true);
        }}
        onInvite={(c) => { setForm(null); setInviting(c); }} />
      <InviteDialog visible={!!inviting} orgId={inviting?.id ?? ""} orgName={inviting?.name ?? null} roles={ADMIN_ROLES} roleLocked
        title={inviting ? `Invitar administrador de ${inviting.name}` : "Invitar administrador"}
        people={[]} initial={{ email: inviting?.email ?? "" }} onClose={() => setInviting(null)}
        onInvited={(email) => { setInviting(null); toast.show(`Invitación enviada a ${email}`); onUsersChanged(); }}
        onCreatedWithoutMail={onUsersChanged} />
      <Dialog visible={!!confirm} destructive={confirm?.kind === "archive"} testID={copy.testID} title={copy.title} onClose={() => setConfirm(null)}
        primary={{ label: copy.cta, onPress: runConfirm, loading: busy, testID: `${copy.testID.replace("-dialog", "")}-confirm` }}
        secondary={{ label: "Cancelar", onPress: () => setConfirm(null), testID: `${copy.testID.replace("-dialog", "")}-cancel` }}>
        <View style={{ gap: space[2] }}>
          <Text style={[type.body, { color: color.text.secondary }]}>{copy.body}</Text>
          <Text testID={`${copy.testID.replace("-dialog", "")}-access-note`} style={[type.body, { color: color.text.secondary }]}>{TENANT_ACCESS_NOTE}</Text>
        </View>
      </Dialog>
    </>
  );

  return { menuItems, dialogs, enter, openCreate: () => setForm({ tenant: null }), openInvite: (t: Target) => setInviting(t) };
}
