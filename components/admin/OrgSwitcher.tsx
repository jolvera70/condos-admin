// components/admin/OrgSwitcher.tsx — UI-SUPERADMIN (§2.2): selector de empresa del superadmin, arriba del menú lateral
// (también en el cajón móvil). Menú anclado en escritorio y hoja inferior en móvil, como OperatorBoardPicker.
// Lista activas y suspendidas A–Z (la lista se pide una vez por sesión: platformStore). Elegir una la recuerda, lleva a
// la misma sección con ?orgId= (desde un condominio, a Condominios) y avisa con un Toast.
import { Ionicons } from "@expo/vector-icons";
import { usePathname, useRouter } from "expo-router";
import React, { useMemo, useRef, useState } from "react";
import { Dimensions, Modal, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import {
  Badge, Button, ErrorState, LoadingState, TextField, color, layout, radius, shadow, space, type, useToast, webFocus,
} from "@/theme";
import { normalize } from "../../lib/boards";
import { switchTarget } from "../../lib/activeOrg";
import { tenantStatusOf } from "../../lib/platform";
import { usePlatformStore } from "./platformStore";
import { useActiveOrg } from "./useActiveOrg";

const WIDTH = 300;
const floating: any = Platform.OS === "web" ? { boxShadow: shadow.md.web } : shadow.md.native;

/** `onChosen`: el cajón móvil se cierra al elegir. */
export function OrgSwitcher({ onChosen }: { onChosen?: () => void } = {}) {
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();
  const { width, height } = useWindowDimensions();
  const mobile = width < layout.breakpointMobile;
  const active = useActiveOrg();
  const tenants = usePlatformStore((s) => s.tenants);
  const loadTenants = usePlatformStore((s) => s.loadTenants);
  const setActiveOrg = usePlatformStore((s) => s.setActiveOrg);
  const [open, setOpen] = useState<{ top: number; left: number } | "sheet" | null>(null);
  const [query, setQuery] = useState("");
  const anchor = useRef<View | null>(null);

  const options = useMemo(() => (tenants.data ?? [])
    .filter((t) => tenantStatusOf(t.status) !== "ARCHIVED")
    .map((t) => ({ id: t.id, name: String(t.name ?? "").trim() || "Empresa sin nombre", suspended: tenantStatusOf(t.status) === "SUSPENDED" }))
    .sort((a, b) => a.name.localeCompare(b.name, "es")), [tenants.data]);
  const visible = options.filter((o) => !query || normalize(o.name).includes(normalize(query)));

  const show = () => {
    if (!open) setQuery("");
    loadTenants();
    const node: any = anchor.current;
    if (mobile) { setOpen(open ? null : "sheet"); return; }
    if (!node?.measureInWindow) { setOpen({ top: 120, left: space[2] }); return; }
    node.measureInWindow((x: number, y: number, _w: number, h: number) => {
      const win = Dimensions.get("window");
      setOpen({ top: Math.min(y + h + 4, win.height - 200), left: Math.max(space[2], Math.min(x, win.width - WIDTH - space[2])) });
    });
  };
  const close = () => setOpen(null);
  const choose = (o: { id: string; name: string }) => {
    close();
    onChosen?.();
    setActiveOrg(o.id, o.name);
    const target = switchTarget(pathname);
    if (target) router.replace({ pathname: target, params: { orgId: o.id } } as any);
    toast.show(`Ahora ves ${o.name}`);
  };

  const label = active.orgName || "Elegir empresa";
  const pos = open && open !== "sheet" ? { top: open.top, left: open.left, width: WIDTH } : { top: 120, left: space[2], width: WIDTH };

  return (
    <View ref={anchor} collapsable={false} style={{ gap: space[1], paddingHorizontal: space[1] }}>
      <Text style={[type.caption, { color: color.text.muted, paddingHorizontal: space[1] }]}>Empresa</Text>
      <Button testID="org-switcher" variant="secondary" icon="chevron-down" iconPosition="right" label={label} fullWidth
        accessibilityLabel={active.orgName ? `Cambiar de empresa. Actual: ${active.orgName}` : "Elegir empresa"} onPress={show} />
      {mobile ? (open ? (
        // Móvil: el selector vive en el cajón (que ya es un Modal); se despliega en línea, sin otro Modal encima.
        <View testID="org-switcher-sheet" accessibilityRole={"menu" as any} aria-label="Empresas"
          style={{ maxHeight: height * 0.5, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border.subtle, paddingVertical: space[2], backgroundColor: color.bg.surface }}>
            <Text style={[type.label, { color: color.text.muted, paddingHorizontal: space[4], paddingVertical: space[2] }]}>Cambiar de empresa</Text>
            {options.length > 8 ? (
              <View style={{ paddingHorizontal: space[4], paddingBottom: space[2] }}>
                <TextField label="Buscar empresa" testID="org-switcher-search" value={query} onChangeText={setQuery} autoCapitalize="none" />
              </View>
            ) : null}
            <ScrollView style={{ flexShrink: 1 }}>
              {tenants.error && !tenants.data ? (
                <ErrorState compact message="No pudimos cargar las empresas." onRetry={() => loadTenants(true)} />
              ) : !tenants.data ? (
                <View style={{ paddingHorizontal: space[4] }}><LoadingState variant="list" rows={3} /></View>
              ) : visible.length === 0 ? (
                <Text style={[type.body, { color: color.text.muted, paddingHorizontal: space[4], paddingVertical: space[3] }]}>
                  {query ? "Ninguna empresa coincide." : "Aún no hay empresas."}
                </Text>
              ) : visible.map((o) => (
                <Pressable key={o.id} testID={`org-switcher-item-${o.id}`} onPress={() => choose(o)} accessibilityRole={"menuitem" as any}
                  accessibilityState={{ selected: o.id === active.orgId }}
                  style={(s: any) => [{ minHeight: layout.minTouch, flexDirection: "row", alignItems: "center", gap: space[3], paddingHorizontal: space[4],
                    backgroundColor: s.hovered ? color.bg.sunken : "transparent" }, webFocus(!!s.focused)]}>
                  <Ionicons name={o.id === active.orgId ? "checkmark" : "briefcase-outline"} size={18} color={color.text.secondary} />
                  <Text numberOfLines={1} style={[type.label, { color: color.text.primary, flex: 1 }]}>{o.name}</Text>
                  {o.suspended ? <Badge size="sm" tone="warning" label="Suspendida" /> : null}
                </Pressable>
              ))}
            </ScrollView>
            <Pressable testID="org-switcher-all" onPress={() => { close(); onChosen?.(); router.push("/admin/tenants" as any); }} accessibilityRole={"menuitem" as any}
              style={(s: any) => [{ minHeight: layout.minTouch, flexDirection: "row", alignItems: "center", gap: space[3], paddingHorizontal: space[4],
                borderTopWidth: 1, borderTopColor: color.border.subtle, marginTop: space[1] }, webFocus(!!s.focused)]}>
              <Ionicons name="list-outline" size={18} color={color.text.link} />
              <Text style={[type.label, { color: color.text.link }]}>Ver todas las empresas</Text>
            </Pressable>
        </View>
      ) : null) : (
      <Modal visible={!!open} transparent animationType="none" onRequestClose={close}>
        <View style={{ flex: 1 }}>
          <Pressable style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
            onPress={close} accessibilityRole="button" accessibilityLabel="Cerrar selector de empresa" />
          <View testID="org-switcher-sheet" accessibilityRole={"menu" as any} aria-label="Empresas"
            style={[{ position: "absolute", ...pos, maxHeight: 420, backgroundColor: color.bg.surface, borderRadius: radius.lg,
              borderWidth: 1, borderColor: color.border.subtle, paddingVertical: space[2] }, floating]}>
            <Text style={[type.label, { color: color.text.muted, paddingHorizontal: space[4], paddingVertical: space[2] }]}>Cambiar de empresa</Text>
            {options.length > 8 ? (
              <View style={{ paddingHorizontal: space[4], paddingBottom: space[2] }}>
                <TextField label="Buscar empresa" testID="org-switcher-search" value={query} onChangeText={setQuery} autoCapitalize="none" />
              </View>
            ) : null}
            <ScrollView style={{ flexShrink: 1 }}>
              {tenants.error && !tenants.data ? (
                <ErrorState compact message="No pudimos cargar las empresas." onRetry={() => loadTenants(true)} />
              ) : !tenants.data ? (
                <View style={{ paddingHorizontal: space[4] }}><LoadingState variant="list" rows={3} /></View>
              ) : visible.length === 0 ? (
                <Text style={[type.body, { color: color.text.muted, paddingHorizontal: space[4], paddingVertical: space[3] }]}>
                  {query ? "Ninguna empresa coincide." : "Aún no hay empresas."}
                </Text>
              ) : visible.map((o) => (
                <Pressable key={o.id} testID={`org-switcher-item-${o.id}`} onPress={() => choose(o)} accessibilityRole={"menuitem" as any}
                  accessibilityState={{ selected: o.id === active.orgId }}
                  style={(s: any) => [{ minHeight: layout.minTouch, flexDirection: "row", alignItems: "center", gap: space[3], paddingHorizontal: space[4],
                    backgroundColor: s.hovered ? color.bg.sunken : "transparent" }, webFocus(!!s.focused)]}>
                  <Ionicons name={o.id === active.orgId ? "checkmark" : "briefcase-outline"} size={18} color={color.text.secondary} />
                  <Text numberOfLines={1} style={[type.label, { color: color.text.primary, flex: 1 }]}>{o.name}</Text>
                  {o.suspended ? <Badge size="sm" tone="warning" label="Suspendida" /> : null}
                </Pressable>
              ))}
            </ScrollView>
            <Pressable testID="org-switcher-all" onPress={() => { close(); onChosen?.(); router.push("/admin/tenants" as any); }} accessibilityRole={"menuitem" as any}
              style={(s: any) => [{ minHeight: layout.minTouch, flexDirection: "row", alignItems: "center", gap: space[3], paddingHorizontal: space[4],
                borderTopWidth: 1, borderTopColor: color.border.subtle, marginTop: space[1] }, webFocus(!!s.focused)]}>
              <Ionicons name="list-outline" size={18} color={color.text.link} />
              <Text style={[type.label, { color: color.text.link }]}>Ver todas las empresas</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      )}
    </View>
  );
}
