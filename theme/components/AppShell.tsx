/**
 * AppShell (S3-02, D-1 + U5 + U13). Lo usa `components/SidebarShell.tsx` con la misma API pública
 * (navItems, isActive, roleLabel, displayName, logout, onPressProfile), así los _layout no cambian.
 *
 * Escritorio (≥768): sidebar blanca de 248 px con borde derecho, Wordmark "condomina", nav de 44 px (activo:
 *   índigo-50 + índigo-700 + barra de 3 px índigo-600 + aria-current), pie con avatar, nombre, rol y "Cerrar
 *   sesión". Contenido directo sobre bg.page, sin tarjeta redondeada (U13).
 * Móvil (<768): topbar blanca de 56 px (hamburguesa, título de la sección, avatar → menú de cuenta), drawer
 *   y, si se pasa `bottomTabs`, tab bar inferior de 64 px (condómino).
 * U5: cerrar sesión SIEMPRE pasa por un Dialog de confirmación; al confirmar borra el token del almacenamiento
 * y del store.
 */
import { Ionicons } from "@expo/vector-icons";
import { Slot } from "expo-router";
import Head from "expo-router/head";
import React, { useState } from "react";
import { Modal, Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { initials } from "../format";
import { color, layout, palette, radius, space, type } from "../tokens";
import { IconButton, webFocus } from "./Button";
import { Skeleton } from "./DataDisplay";
import { Dialog, Menu } from "./Feedback";

export type NavItem = { label: string; route: string; icon: keyof typeof Ionicons.glyphMap; badge?: number };

/** `nav-item-<ruta>`: último segmento sin grupo; la raíz del grupo es "inicio". */
export function navTestId(route: string): string {
  const seg = route.split("/").filter((s) => s && !/^\(.*\)$/.test(s)).pop();
  return `nav-item-${seg ? seg.replace(/[^a-z0-9-]/gi, "-").toLowerCase() : "inicio"}`;
}

export function NavItemRow({ item, active, onPress }: { item: NavItem; active: boolean; onPress: () => void }) {
  const filled = (item.icon as string).replace("-outline", "") as keyof typeof Ionicons.glyphMap;
  return (
    <Pressable testID={navTestId(item.route)} onPress={onPress} accessibilityRole="link" accessibilityState={{ selected: active }}
      aria-current={active ? "page" : undefined}
      style={(s: any) => [{
        flexDirection: "row", alignItems: "center", gap: space[3], minHeight: layout.minTouch, paddingHorizontal: space[3],
        borderRadius: radius.md, borderLeftWidth: 3, borderLeftColor: active ? color.action.primary : "transparent",
        backgroundColor: active ? color.action.subtleBg : s.hovered ? color.bg.sunken : "transparent",
      }, webFocus(!!s.focused)]}>
      <Ionicons name={active && (Ionicons.glyphMap as any)[filled] ? filled : item.icon} size={20} color={active ? color.action.subtleText : color.text.secondary} />
      <Text style={[active ? type.bodyStrong : type.label, { flex: 1, fontSize: 14, lineHeight: 20, color: active ? color.action.subtleText : color.text.secondary }]}>{item.label}</Text>
      {!!item.badge && (
        <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: color.feedback.error.solid, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 }}>
          <Text style={[type.caption, { color: color.text.onPrimary }]}>{item.badge}</Text>
        </View>
      )}
    </Pressable>
  );
}

/** Logotipo provisional "condomina" (isotipo índigo-900 con arco terracota + palabra). Un solo lugar para cambiarlo. */
export function Wordmark({ inverse = false }: { inverse?: boolean }) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="condomina" style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
      <View style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: inverse ? color.text.onBrand : color.bg.brand, alignItems: "center", justifyContent: "flex-end", overflow: "hidden" }}>
        <View style={{ width: 14, height: 16, borderTopLeftRadius: 7, borderTopRightRadius: 7, backgroundColor: color.accent }} />
      </View>
      <Text style={[type.h3, { color: inverse ? color.text.onBrand : color.bg.brand, letterSpacing: -0.2 }]}>condomina</Text>
    </View>
  );
}

function Avatar({ name, size }: { name: string; size: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: palette.indigo[100], alignItems: "center", justifyContent: "center" }}>
      <Text style={[type.caption, { color: palette.indigo[800], fontSize: size >= 36 ? 14 : 12 }]}>{initials(name)}</Text>
    </View>
  );
}

export type AppShellProps = {
  navItems: NavItem[];
  isActive: (route: string) => boolean;
  roleLabel: string;
  displayName: string;
  logout: () => void | Promise<void>;
  onNavigate: (route: string) => void;
  onPressProfile?: () => void;
  /** Tab bar inferior en móvil (condómino): hasta 3 rutas; "Más" abre el drawer. */
  bottomTabs?: NavItem[];
  /** Bloque bajo el logo (p. ej. selector de unidad del condómino). */
  /** UI-SUPERADMIN: también una función que recibe `closeDrawer` (p. ej. el selector de empresa cierra el cajón al elegir). */
  sidebarTop?: React.ReactNode | ((api: { closeDrawer: () => void }) => React.ReactNode);
  /** Mientras se resuelve `me`: skeleton de 5 ítems. */
  loading?: boolean;
};

export function AppShell({ navItems, isActive, roleLabel, displayName, logout, onNavigate, onPressProfile, bottomTabs, sidebarTop, loading }: AppShellProps) {
  const { width } = useWindowDimensions();
  const isMobile = width < layout.breakpointMobile;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const name = displayName || "Usuario";
  const current = navItems.find((n) => isActive(n.route));

  const go = (route: string) => {
    setDrawerOpen(false);
    onNavigate(route);
  };
  const askLogout = () => {
    setMenuOpen(false);
    setDrawerOpen(false);
    setConfirmLogout(true);
  };

  const nav = (
    <View style={{ gap: space[1] }}>
      {loading
        ? Array.from({ length: 5 }).map((_, i) => <View key={i} style={{ height: layout.minTouch, justifyContent: "center", paddingHorizontal: space[3] }}><Skeleton width="70%" /></View>)
        : navItems.map((item) => <NavItemRow key={item.route} item={item} active={isActive(item.route)} onPress={() => go(item.route)} />)}
    </View>
  );

  const footer = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space[2], paddingTop: space[3], borderTopWidth: 1, borderTopColor: color.border.subtle }}>
      <Pressable disabled={!onPressProfile} onPress={onPressProfile} accessibilityRole={onPressProfile ? "button" : undefined}
        accessibilityLabel={onPressProfile ? "Ver perfil" : undefined}
        style={(s: any) => [{ flex: 1, flexDirection: "row", alignItems: "center", gap: space[3], minHeight: layout.minTouch, borderRadius: radius.md }, webFocus(!!s.focused)]}>
        <Avatar name={name} size={36} />
        <View style={{ flexShrink: 1 }}>
          <Text numberOfLines={1} style={[type.bodyStrong, { fontSize: 14, lineHeight: 20, color: color.text.primary }]}>{name}</Text>
          <Text numberOfLines={1} style={[type.caption, { color: color.text.muted }]}>{roleLabel}</Text>
        </View>
      </Pressable>
      <IconButton testID="logout-button" icon="log-out-outline" accessibilityLabel="Cerrar sesión" onPress={askLogout} bordered={false} />
    </View>
  );
  // S12-04 (Diseño §3.2): enlace al aviso de privacidad bajo el pie de usuario (escritorio y drawer).
  const privacyLink = (
    <Pressable testID="nav-privacy" onPress={() => go("/aviso-de-privacidad")} accessibilityRole="link" accessibilityLabel="Aviso de privacidad"
      style={(s: any) => [{ minHeight: layout.minTouch, justifyContent: "center", paddingHorizontal: space[2], borderRadius: radius.sm, alignSelf: "flex-start" }, webFocus(!!s.focused)]}>
      {({ hovered, focused }: any) => (
        <Text style={[type.caption, { color: color.text.link, textDecorationLine: hovered || focused ? "underline" : "none" }]}>Aviso de privacidad</Text>
      )}
    </Pressable>
  );

  const sidebarBody = (
    <>
      <View style={{ flex: 1, minHeight: 0, gap: space[6] }}>
        <View style={{ paddingHorizontal: space[2] }}><Wordmark /></View>
        {typeof sidebarTop === "function" ? sidebarTop({ closeDrawer: () => setDrawerOpen(false) }) : sidebarTop}
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: space[4] }}>{nav}</ScrollView>
      </View>
      {footer}
      {privacyLink}
    </>
  );

  const logoutDialog = (
    <Dialog
      visible={confirmLogout}
      title="¿Cerrar sesión?"
      onClose={() => setConfirmLogout(false)}
      destructive
      secondary={{ label: "Cancelar", onPress: () => setConfirmLogout(false), testID: "logout-cancel" }}
      primary={{ label: "Cerrar sesión", testID: "logout-confirm", onPress: async () => { setConfirmLogout(false); await logout(); } }}
    >
      Tendrás que volver a escribir tu correo y contraseña.
    </Dialog>
  );

  const webFull: any = Platform.OS === "web" ? { height: "100vh" } : {};
  // QA-S3-H1: título del documento con la sección actual.
  const pageTitle = <Head><title>{current ? `${current.label} · condomina` : "condomina"}</title></Head>;

  if (isMobile) {
    const tabActive = (r: string) => isActive(r);
    const moreActive = !!bottomTabs && !bottomTabs.some((t) => tabActive(t.route));
    return (
      <View style={[{ flex: 1, backgroundColor: color.bg.page }, webFull]}>
        {pageTitle}
        <View style={{ height: 56, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: color.bg.surface, borderBottomWidth: 1, borderBottomColor: color.border.subtle, paddingHorizontal: space[2] }}>
          <IconButton testID="topbar-menu" icon="menu" accessibilityLabel="Abrir menú" onPress={() => setDrawerOpen(true)} bordered={false} />
          <Text numberOfLines={1} accessibilityRole="header" style={[type.h3, { color: color.text.primary, flex: 1, textAlign: "center" }]}>{current?.label ?? "condomina"}</Text>
          <Pressable testID="account-menu-button" onPress={() => setMenuOpen(true)} accessibilityRole="button" accessibilityLabel="Abrir menú de cuenta"
            style={(s: any) => [{ width: layout.minTouch, height: layout.minTouch, alignItems: "center", justifyContent: "center", borderRadius: radius.pill }, webFocus(!!s.focused)]}>
            <Avatar name={name} size={32} />
          </Pressable>
        </View>

        <View style={{ flex: 1, minHeight: 0, overflow: "hidden" }}><Slot /></View>

        {!!bottomTabs?.length && (
          <View testID="condomino-tabbar" accessibilityRole="tablist" style={{ height: 64, flexDirection: "row", backgroundColor: color.bg.surface, borderTopWidth: 1, borderTopColor: color.border.subtle }}>
            {[...bottomTabs, { label: "Más", route: "__more__", icon: "ellipsis-horizontal" as const }].map((t) => {
              const active = t.route === "__more__" ? moreActive : tabActive(t.route);
              const filled = (t.icon as string).replace("-outline", "") as keyof typeof Ionicons.glyphMap;
              return (
                <Pressable key={t.route} testID={t.route === "__more__" ? "tab-mas" : navTestId(t.route).replace("nav-item-", "tab-")}
                  accessibilityRole="tab" accessibilityState={{ selected: active }} accessibilityLabel={t.label}
                  onPress={() => (t.route === "__more__" ? setDrawerOpen(true) : go(t.route))}
                  style={(s: any) => [{ flex: 1, minHeight: layout.minTouch, alignItems: "center", justifyContent: "center", gap: 2 }, webFocus(!!s.focused)]}>
                  <Ionicons name={active && (Ionicons.glyphMap as any)[filled] ? filled : t.icon} size={22} color={active ? color.action.subtleText : color.text.secondary} />
                  <Text style={[type.caption, { color: active ? color.action.subtleText : color.text.secondary }]}>{t.label}</Text>
                </Pressable>
              );
            })}
          </View>
        )}

        <Modal visible={drawerOpen} transparent animationType="none" onRequestClose={() => setDrawerOpen(false)}>
          <View style={{ flex: 1, flexDirection: "row" }}>
            <View testID="app-drawer" style={{ width: 280, maxWidth: "85%", backgroundColor: color.bg.surface, padding: space[4], paddingTop: space[5] }}>
              <View style={{ position: "absolute", top: space[3], right: space[2], zIndex: 1 }}>
                <IconButton icon="close" accessibilityLabel="Cerrar menú" onPress={() => setDrawerOpen(false)} bordered={false} />
              </View>
              {sidebarBody}
            </View>
            <Pressable style={{ flex: 1, backgroundColor: color.bg.overlay }} onPress={() => setDrawerOpen(false)} accessibilityRole="button" accessibilityLabel="Cerrar menú" />
          </View>
        </Modal>

        <Menu
          visible={menuOpen}
          onClose={() => setMenuOpen(false)}
          testID="account-menu"
          header={
            <View>
              <Text style={[type.bodyStrong, { color: color.text.primary }]}>{name}</Text>
              <Text style={[type.caption, { color: color.text.muted }]}>{roleLabel}</Text>
            </View>
          }
          items={[
            ...(onPressProfile ? [{ label: "Perfil", icon: "person-outline" as const, onPress: () => { setMenuOpen(false); onPressProfile(); } }] : []),
            { label: "Aviso de privacidad", icon: "document-text-outline", testID: "account-menu-privacy", onPress: () => { setMenuOpen(false); onNavigate("/aviso-de-privacidad"); } },
            { label: "Cerrar sesión", icon: "log-out-outline", tone: "danger", testID: "logout-button", onPress: askLogout },
          ]}
        />
        {logoutDialog}
      </View>
    );
  }

  return (
    <View style={[{ flex: 1, flexDirection: "row", backgroundColor: color.bg.page }, webFull]}>
      {pageTitle}
      <View testID="app-sidebar" accessibilityRole={"navigation" as any}
        style={[{ width: layout.sidebarWidth, backgroundColor: color.bg.surface, borderRightWidth: 1, borderRightColor: color.border.subtle, paddingTop: space[6], paddingHorizontal: space[3], paddingBottom: space[4] },
          Platform.OS === "web" ? ({ height: "100vh", position: "sticky", top: 0 } as any) : { flex: 0 }]}>
        {sidebarBody}
      </View>
      <View style={{ flex: 1, minHeight: 0, minWidth: 0 }}>
        <Slot />
      </View>
      {logoutDialog}
    </View>
  );
}

/** Contenedor de pantalla migrada: scroll, fondo de página, padding responsivo y ancho máximo centrado. */
export function Screen({ children, maxWidth = layout.contentMaxWidth, testID }: { children: React.ReactNode; maxWidth?: number; testID?: string }) {
  const { width } = useWindowDimensions();
  const pad = width < layout.breakpointMobile ? layout.pagePaddingMobile : layout.pagePaddingDesktop;
  return (
    <ScrollView testID={testID} style={{ flex: 1, backgroundColor: color.bg.page }} contentContainerStyle={{ padding: pad, paddingBottom: pad + space[6] }}>
      <View style={{ width: "100%", maxWidth, alignSelf: "center" }}>{children}</View>
    </ScrollView>
  );
}
