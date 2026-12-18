// app/(condomino)/_layout.tsx
import { Ionicons } from "@expo/vector-icons";
import { usePathname } from "expo-router";
import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { NavItem, SidebarShell } from "../../components/SidebarShell";
import { MyUnit, pickSelectedUnit, useMyUnits, useSelectedUnitStore } from "../../lib/condomino";
import { useApp } from "../../lib/store";
import { Menu, color, layout, radius, space, type, webFocus } from "@/theme";

const BASE_NAV_ITEMS: NavItem[] = [
  { label: "Inicio", route: "/(condomino)", icon: "home-outline" },
  { label: "Mis pagos", route: "/(condomino)/mis-pagos", icon: "card-outline" },
  { label: "Reservas", route: "/(condomino)/reservas", icon: "calendar-outline" },
  { label: "Incidencias", route: "/(condomino)/incidencias", icon: "construct-outline" },
  { label: "Comunicados", route: "/(condomino)/comunicados", icon: "megaphone-outline" },
  { label: "Finanzas del condominio", route: "/(condomino)/finanzas", icon: "pie-chart-outline" },
];

// Exclusivos del comité de vigilancia: siempre las últimas dos opciones.
const COMMITTEE_NAV_ITEMS: NavItem[] = [
  { label: "Aprobaciones", route: "/(condomino)/aprobaciones", icon: "checkmark-done-outline" },
  { label: "Actas", route: "/(condomino)/actas", icon: "document-text-outline" },
];

// S3-02: tab bar inferior del condómino en móvil (Inicio · Pagos · Reservas · Más).
const BOTTOM_TABS: NavItem[] = [
  { label: "Inicio", route: "/(condomino)", icon: "home-outline" },
  { label: "Pagos", route: "/(condomino)/mis-pagos", icon: "card-outline" },
  { label: "Reservas", route: "/(condomino)/reservas", icon: "calendar-outline" },
];

/** Selector de unidad bajo el logo: con una sola unidad es texto; con varias abre una lista. */
function UnitSelector({ units }: { units: MyUnit[] }) {
  const { unitId, setUnitId } = useSelectedUnitStore();
  const [open, setOpen] = useState(false);
  const active = units.filter((u) => u.status !== "INACTIVE");
  const selected = pickSelectedUnit(units, unitId);
  if (!selected) return null;
  const many = active.length > 1;
  return (
    <View>
      <Pressable
        testID="unit-selector"
        disabled={!many}
        onPress={() => setOpen(true)}
        accessibilityRole={many ? "button" : undefined}
        accessibilityLabel={many ? `Unidad ${selected.identifier}. Cambiar unidad` : undefined}
        style={(s: any) => [{ minHeight: layout.minTouch, flexDirection: "row", alignItems: "center", gap: space[2], paddingHorizontal: space[2], borderRadius: radius.md, backgroundColor: s.hovered && many ? color.bg.sunken : "transparent" }, webFocus(!!s.focused)]}
      >
        <View style={{ flex: 1 }}>
          <Text style={[type.caption, { color: color.text.muted }]}>Tu unidad</Text>
          <Text numberOfLines={1} style={[type.bodyStrong, { fontSize: 14, lineHeight: 20, color: color.text.primary }]}>{selected.identifier}</Text>
        </View>
        {many && <Ionicons name="chevron-down" size={18} color={color.text.secondary} />}
      </Pressable>
      <Menu
        visible={open}
        onClose={() => setOpen(false)}
        anchor="top-left"
        testID="unit-selector-menu"
        items={active.map((u) => ({ label: u.identifier, icon: u.id === selected.id ? "checkmark" : "home-outline", onPress: () => { setUnitId(u.id); setOpen(false); } }))}
      />
    </View>
  );
}

export default function CondominoLayout() {
  const pathname = usePathname();
  const { me, logout } = useApp();
  const { units, isCommitteeMember } = useMyUnits();

  const navItems = isCommitteeMember ? [...BASE_NAV_ITEMS, ...COMMITTEE_NAV_ITEMS] : BASE_NAV_ITEMS;
  const roleLabel = isCommitteeMember ? "Comité de vigilancia" : "Condómino";
  const displayName = (me as any)?.name ?? me?.email ?? "";

  const isActive = (route: string) => {
    const path = route.replace("/(condomino)", "") || "/";
    if (path === "/") {
      return pathname === "/(condomino)" || pathname === "/" || pathname === "";
    }
    return pathname === path || pathname.startsWith(`${path}/`);
  };

  return (
    <SidebarShell
      navItems={navItems}
      isActive={isActive}
      roleLabel={roleLabel}
      displayName={displayName}
      logout={logout}
      bottomTabs={BOTTOM_TABS}
      sidebarTop={<UnitSelector units={units} />}
      loading={!me}
    />
  );
}
