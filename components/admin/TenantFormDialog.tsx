// components/admin/TenantFormDialog.tsx — UI-SUPERADMIN (§3.4): crear o editar una empresa. Al crear, el mismo Dialog
// pasa a la confirmación "{Empresa} ya está en condomina" con "Invitar administrador" (§3.5).
// Crear: POST /tenant {name, slug, email, phone?, address?}. Editar: PUT /tenant/{id} con solo lo que cambió.
import React, { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Banner, Dialog, TextField, color, space, type } from "@/theme";
import { apiAuth } from "../../lib/api";
import { slugify, tenantFormProblems, type TenantForm, type TenantVm } from "../../lib/platform";

const EMPTY: TenantForm = { name: "", email: "", phone: "", address: "", slug: "" };

export function TenantFormDialog({ visible, tenant, tenants, onClose, onSaved, onInvite }: {
  visible: boolean;
  /** null = nueva empresa. */
  tenant: TenantVm | null;
  tenants: { id: string; name: string }[];
  onClose: () => void;
  /** Se guardó (para refrescar la lista). `created` lleva la empresa nueva. */
  onSaved: (kind: "created" | "updated", created?: { id: string; name: string; email: string }) => void;
  /** "Invitar administrador" desde la confirmación. */
  onInvite: (t: { id: string; name: string; email: string }) => void;
}) {
  const creating = !tenant;
  const [f, setF] = useState<TenantForm>(EMPTY);
  const [base, setBase] = useState<TenantForm>(EMPTY);
  const [slugEdited, setSlugEdited] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ id: string; name: string; email: string } | null>(null);

  useEffect(() => {
    if (!visible) return;
    const start = tenant ? { name: tenant.name, email: tenant.email, phone: tenant.phone, address: tenant.address, slug: tenant.slug } : EMPTY;
    setF(start); setBase(start); setSlugEdited(false); setTouched({}); setSaving(false); setServerError(null); setCreated(null);
  }, [visible, tenant]);

  const problems = tenantFormProblems(f, tenants, { creating, exceptId: tenant?.id });
  const invalid = Object.values(problems).some(Boolean);
  const clean = { name: f.name.replace(/\s+/g, " ").trim(), email: f.email.trim().toLowerCase(), phone: f.phone.trim(), address: f.address.trim() };
  const changes: Record<string, string> = {};
  if (!creating) {
    if (clean.name !== base.name) changes.name = clean.name;
    if (clean.email !== base.email.toLowerCase()) changes.email = clean.email;
    if (clean.phone !== base.phone) changes.phone = clean.phone;
    if (clean.address !== base.address) changes.address = clean.address;
  }
  const unchanged = !creating && Object.keys(changes).length === 0;
  const show = (k: keyof typeof problems) => (touched[k] ? problems[k] ?? undefined : undefined);
  const touch = (k: string) => () => setTouched((t) => ({ ...t, [k]: true }));
  const set = (k: keyof TenantForm) => (v: string) => setF((p) => {
    const n = { ...p, [k]: v };
    if (k === "name" && creating && !slugEdited) n.slug = slugify(v);
    return n;
  });

  const submit = async () => {
    setTouched({ name: true, email: true, phone: true, address: true, slug: true });
    if (invalid || unchanged || saving) return;
    setSaving(true);
    setServerError(null);
    try {
      if (creating) {
        const res: any = await apiAuth("/tenant", "POST", {
          name: clean.name, slug: f.slug, email: clean.email,
          ...(clean.phone ? { phone: clean.phone } : {}), ...(clean.address ? { address: clean.address } : {}),
        });
        const c = { id: String(res?.id ?? ""), name: clean.name, email: clean.email };
        setCreated(c);
        onSaved("created", c);
      } else {
        await apiAuth(`/tenant/${encodeURIComponent(tenant!.id)}`, "PUT", changes);
        onSaved("updated");
      }
    } catch (e: any) {
      console.warn("[TenantFormDialog] falló guardar", e?.status ?? "");
      setServerError(e?.status === 400 || e?.status === 409 ? "Ya existe una empresa con ese nombre o identificador."
        : "No pudimos guardar la empresa. Inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  };

  if (created) {
    return (
      <Dialog visible={visible} testID="tenant-created" title={`${created.name} ya está en condomina`} onClose={onClose}
        primary={{ label: "Invitar administrador", onPress: () => onInvite(created), testID: "tenant-created-invite" }}
        secondary={{ label: "Ahora no", onPress: onClose, testID: "tenant-created-later" }}>
        El siguiente paso es invitar a su administrador para que dé de alta sus condominios.
      </Dialog>
    );
  }

  return (
    <Dialog visible={visible} testID="tenant-form" title={creating ? "Nueva empresa" : `Editar ${tenant?.name ?? ""}`} onClose={onClose} scrollable
      primary={{ label: saving ? "Guardando…" : creating ? "Crear empresa" : "Guardar cambios", onPress: submit, loading: saving,
        disabled: invalid || unchanged, testID: "tenant-form-submit" }}
      secondary={{ label: "Cancelar", onPress: onClose, testID: "tenant-form-cancel" }}>
      <View style={{ gap: space[4] }}>
        {serverError ? <Banner tone="error" message={serverError} testID="tenant-form-error" /> : null}
        <TextField label="Nombre de la empresa" required testID="tenant-form-name" value={f.name} onChangeText={set("name")}
          onBlur={touch("name")} errorText={show("name")} maxLength={80} />
        <TextField label="Correo de contacto" kind="email" required testID="tenant-form-email" value={f.email} onChangeText={set("email")}
          onBlur={touch("email")} errorText={show("email")} placeholder="contacto@empresa.com"
          helperText="A este correo escribiremos sobre la cuenta. No da acceso a condomina." />
        <TextField label="Teléfono" testID="tenant-form-phone" value={f.phone} onChangeText={set("phone")} keyboardType="phone-pad"
          onBlur={touch("phone")} errorText={show("phone")} maxLength={30} />
        <TextField label="Dirección" testID="tenant-form-address" value={f.address} onChangeText={set("address")}
          onBlur={touch("address")} errorText={show("address")} maxLength={200} />
        {creating ? (
          <TextField label="Identificador web" testID="tenant-form-slug" value={f.slug} autoCapitalize="none"
            onChangeText={(v) => { setSlugEdited(true); setF((p) => ({ ...p, slug: v })); }}
            onBlur={touch("slug")} errorText={show("slug")} helperText="Solo minúsculas, números y guiones (3 a 40)." maxLength={40} />
        ) : (
          <Text style={[type.caption, { color: color.text.muted }]}>El identificador web no cambia después de crear la empresa.</Text>
        )}
      </View>
    </Dialog>
  );
}
