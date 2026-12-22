/**
 * Retroalimentación (S3-02): Banner, EmptyState, ErrorState, LoadingState, Dialog, Toast y Menu.
 * Reemplazan mensajes con emojis, ActivityIndicator sueltos, Alert.alert y modales hechos a mano.
 */
import { Ionicons } from "@expo/vector-icons";
import React, { createContext, useCallback, useContext, useRef, useState } from "react";
import { Modal, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { Button, webFocus } from "./Button";
import { Skeleton } from "./DataDisplay";
import { FeedbackTone, color, layout, radius, shadow, space, type } from "../tokens";

const toneIcon: Record<FeedbackTone, keyof typeof Ionicons.glyphMap> = {
  success: "checkmark-circle", warning: "warning", error: "alert-circle", info: "information-circle", neutral: "information-circle-outline",
};
const floating: any = (lvl: "md" | "lg") => (Platform.OS === "web" ? { boxShadow: shadow[lvl].web } : shadow[lvl].native);

/* ---------------- Banner ---------------- */
export function Banner({ tone, title, message, action, onDismiss, testID }: {
  tone: FeedbackTone; title?: string; message: React.ReactNode;
  action?: { label: string; onPress: () => void }; onDismiss?: () => void; testID?: string;
}) {
  const t = color.feedback[tone];
  return (
    <View testID={testID} accessibilityRole="alert" style={{ flexDirection: "row", alignItems: "flex-start", gap: space[3], backgroundColor: t.bg, borderWidth: 1, borderColor: t.border, borderLeftWidth: 4, borderLeftColor: t.solid, borderRadius: radius.lg, padding: space[4], flexWrap: "wrap" }}>
      <Ionicons name={toneIcon[tone]} size={20} color={t.fg} />
      <View style={{ flex: 1, minWidth: 200, gap: 2 }}>
        {!!title && <Text style={[type.bodyStrong, { color: t.fg }]}>{title}</Text>}
        {typeof message === "string" ? <Text style={[type.body, { color: color.text.primary }]}>{message}</Text> : message}
      </View>
      {/* UI-CONDOMINIOS: acción de 44 px (DoD visual; hitSlop no aplica en web). */}
      {!!action && <Button label={action.label} onPress={action.onPress} variant="secondary" />}
      {!!onDismiss && <Button label="Cerrar aviso" onPress={onDismiss} variant="ghost" size="sm" />}
    </View>
  );
}

/* ---------------- EmptyState ---------------- */
export function EmptyState({ icon = "file-tray-outline", title, description, action, compact, testID }: {
  icon?: keyof typeof Ionicons.glyphMap; title: string; description?: string;
  action?: { label: string; onPress: () => void }; compact?: boolean; testID?: string;
}) {
  return (
    <View testID={testID} style={{ alignItems: "center", paddingVertical: compact ? space[6] : space[10], paddingHorizontal: space[6], gap: space[3] }}>
      <View style={{ width: compact ? 44 : 56, height: compact ? 44 : 56, borderRadius: radius.pill, backgroundColor: color.action.subtleBg, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name={icon} size={compact ? 22 : 28} color={color.action.primary} />
      </View>
      <Text style={[type.h3, { color: color.text.primary, textAlign: "center" }]}>{title}</Text>
      {!!description && <Text style={[type.body, { color: color.text.muted, textAlign: "center", maxWidth: 420 }]}>{description}</Text>}
      {!!action && <Button label={action.label} onPress={action.onPress} variant="secondary" />}
    </View>
  );
}

/* ---------------- ErrorState ---------------- */
export function ErrorState({ message = "No pudimos cargar la información.", description = "Revisa tu conexión e inténtalo de nuevo.", onRetry, compact, testID }: {
  message?: string; description?: string; onRetry?: () => void; compact?: boolean; testID?: string;
}) {
  // Nunca e.message crudo del backend: texto humano y "Reintentar" que vuelve a pedir solo este bloque.
  return (
    <View testID={testID} accessibilityRole="alert" style={{ alignItems: "center", paddingVertical: compact ? space[6] : space[10], gap: space[3] }}>
      <Ionicons name="cloud-offline-outline" size={compact ? 24 : 32} color={color.feedback.error.fg} />
      <Text style={[type.bodyStrong, { color: color.text.primary, textAlign: "center" }]}>{message}</Text>
      <Text style={[type.body, { color: color.text.muted, textAlign: "center" }]}>{description}</Text>
      {!!onRetry && <Button label="Reintentar" icon="refresh" onPress={onRetry} variant="secondary" />}
    </View>
  );
}

/* ---------------- LoadingState ---------------- */
export function LoadingState({ variant = "list", rows = 4, testID }: { variant?: "list" | "cards" | "fields"; rows?: number; testID?: string }) {
  return (
    <View testID={testID} accessibilityLabel="Cargando" accessibilityRole="progressbar" aria-busy style={{ gap: space[3], paddingVertical: space[4] }}>
      {variant === "cards" ? (
        <View style={{ flexDirection: "row", gap: space[4], flexWrap: "wrap" }}>
          {Array.from({ length: rows }).map((_, i) => <Skeleton key={i} width={220} height={104} radius={radius.lg} />)}
        </View>
      ) : variant === "fields" ? (
        Array.from({ length: rows }).map((_, i) => (
          <View key={i} style={{ gap: 6 }}><Skeleton width={140} height={14} /><Skeleton width="100%" height={layout.controlHeight} radius={radius.md} /></View>
        ))
      ) : (
        Array.from({ length: rows }).map((_, i) => (
          <View key={i} style={{ flexDirection: "row", gap: space[3], alignItems: "center", paddingHorizontal: space[4] }}>
            <View style={{ flex: 1, gap: 6 }}><Skeleton width="60%" /><Skeleton width="35%" height={12} /></View>
            <Skeleton width={80} />
          </View>
        ))
      )}
    </View>
  );
}

/* ---------------- Dialog ---------------- */
export function Dialog({ visible, title, children, onClose, primary, secondary, destructive, testID, scrollable }: {
  visible: boolean; title: string; children?: React.ReactNode; onClose: () => void;
  primary?: { label: string; onPress: () => void; loading?: boolean; disabled?: boolean; testID?: string };
  secondary?: { label: string; onPress: () => void; testID?: string };
  destructive?: boolean; testID?: string;
  /** UI-PERSONAL: formularios largos; el contenido se desplaza y título y botones quedan fijos. */
  scrollable?: boolean;
}) {
  // UI-PERSONAL / UI-USUARIOS (10): sin animación de salida, por la misma razón que Menu (abajo): un Modal que se
  // desmonta tarde devuelve el foco al botón que lo abrió y se lo quita al Dialog que ya está abierto.
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: color.bg.overlay, alignItems: "center", justifyContent: "center", padding: space[4] }}>
        <View testID={testID} accessibilityRole={"dialog" as any} aria-modal aria-label={title}
          style={[{ width: 520, maxWidth: "100%", maxHeight: "100%", backgroundColor: color.bg.surface, borderRadius: radius.xl, padding: space[6], gap: space[4] }, floating("lg")]}>
          <Text accessibilityRole="header" style={[type.h2, { color: color.text.primary }]}>{title}</Text>
          {typeof children === "string" ? <Text style={[type.body, { color: color.text.secondary }]}>{children}</Text>
            : scrollable ? <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingBottom: space[1] }}>{children}</ScrollView> : children}
          {(primary || secondary) && (
            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: space[2], flexWrap: "wrap" }}>
              {secondary && <Button testID={secondary.testID} label={secondary.label} onPress={secondary.onPress} variant="ghost" />}
              {primary && <Button testID={primary.testID} label={primary.label} onPress={primary.onPress} loading={primary.loading} disabled={primary.disabled} variant={destructive ? "danger" : "primary"} />}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

/* ---------------- Menu (popover de cuenta) ---------------- */
export type MenuItem = { label: string; onPress: () => void; icon?: keyof typeof Ionicons.glyphMap; tone?: "default" | "danger"; testID?: string };
export function Menu({ visible, onClose, header, items, testID, anchor = "top-right", at }: {
  visible: boolean; onClose: () => void; header?: React.ReactNode; items: MenuItem[]; testID?: string;
  /** S8-01: "sheet" = hoja inferior a todo lo ancho (móvil). */
  anchor?: "top-right" | "top-left" | "bottom-left" | "sheet";
  /** S8-01: popover anclado a un botón (coordenadas de ventana); tiene prioridad sobre `anchor`. */
  at?: { top: number; left: number };
}) {
  const pos = at ? { top: at.top, left: at.left }
    : anchor === "sheet" ? { bottom: 0, left: 0, right: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0, paddingBottom: space[4] }
      : anchor === "top-right" ? { top: 60, right: space[3] } : anchor === "top-left" ? { top: 112, left: space[3] } : { bottom: 76, left: space[3] };
  // UI-PERSONAL: sin animación de salida. Con "fade" el Modal del menú se desmontaba ~300 ms después de cerrarse y, al
  // desmontarse, react-native-web devolvía el foco al botón que lo abrió: si en ese momento ya estaba abierto el Dialog
  // de la acción elegida, el foco salía del campo que se estaba escribiendo y lo tecleado se perdía.
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View style={{ flex: 1 }}>
        {/* S8-01: el fondo que cierra es HERMANO del menú (no lo envuelve): sin controles anidados (axe nested-interactive). */}
        <Pressable style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }} onPress={onClose}
          accessibilityRole="button" accessibilityLabel="Cerrar menú" />
        <View testID={testID} accessibilityRole={"menu" as any}
          style={[{ position: "absolute", ...pos, minWidth: 232, backgroundColor: color.bg.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border.subtle, paddingVertical: space[2] }, floating("md")]}>
          {header ? <View style={{ paddingHorizontal: space[4], paddingVertical: space[2], borderBottomWidth: 1, borderBottomColor: color.border.subtle, marginBottom: space[1] }}>{header}</View> : null}
          {items.map((it) => (
            <Pressable key={it.label} testID={it.testID} onPress={it.onPress} accessibilityRole={"menuitem" as any}
              style={(s: any) => [{ minHeight: layout.minTouch, flexDirection: "row", alignItems: "center", gap: space[3], paddingHorizontal: space[4], backgroundColor: s.hovered ? color.bg.sunken : "transparent" }, webFocus(!!s.focused)]}>
              {it.icon && <Ionicons name={it.icon} size={18} color={it.tone === "danger" ? color.feedback.error.fg : color.text.secondary} />}
              <Text style={[type.label, { color: it.tone === "danger" ? color.feedback.error.fg : color.text.primary }]}>{it.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </Modal>
  );
}

/* ---------------- Toast (provider + hook) ---------------- */
type ToastMsg = { id: number; tone: FeedbackTone; text: string };
const ToastCtx = createContext<{ show: (text: string, tone?: FeedbackTone) => void }>({ show: () => {} });
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastMsg[]>([]);
  const seq = useRef(0);
  const show = useCallback((text: string, tone: FeedbackTone = "success") => {
    const id = ++seq.current;
    setItems((xs) => [...xs, { id, tone, text }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), tone === "error" ? 6000 : 4000);
  }, []);
  return (
    <ToastCtx.Provider value={{ show }}>
      {children}
      <View pointerEvents="box-none" style={{ position: Platform.OS === "web" ? ("fixed" as any) : "absolute", bottom: space[6], right: space[6], left: space[6], alignItems: Platform.OS === "web" ? "flex-end" : "center", gap: space[2], zIndex: 1000 }}>
        {items.map((t) => (
          <View key={t.id} testID="toast" accessibilityLiveRegion="polite" accessibilityRole="alert"
            style={[{ flexDirection: "row", alignItems: "center", gap: space[2], backgroundColor: color.text.primary, borderRadius: radius.md, paddingHorizontal: space[4], paddingVertical: space[3], maxWidth: 420 }, floating("md")]}>
            <Ionicons name={toneIcon[t.tone]} size={18} color={t.tone === "error" ? color.feedback.error.border : t.tone === "success" ? color.feedback.success.border : color.text.onPrimary} />
            <Text style={[type.body, { color: color.text.onPrimary }]}>{t.text}</Text>
          </View>
        ))}
      </View>
    </ToastCtx.Provider>
  );
}
