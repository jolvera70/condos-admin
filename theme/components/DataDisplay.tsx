/**
 * Presentación de datos (S3-02): Card, PageHeader, KpiCard, Badge, ChargeStatusBadge, ReconciliationBadge,
 * MoneyText, ListRow, Tabs, Skeleton, ProgressBar. Reemplazan las copias locales de cada pantalla.
 */
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Platform, Pressable, ScrollView, Text, TextStyle, View, ViewStyle } from "react-native";
import { formatMoney, reconciliationLabel, statusInfo } from "../format";
import { FeedbackTone, StatusMap, chargeStatus, color, layout, radius, reconciliationStatus, shadow, space, taskStatus, type } from "../tokens";
import { webFocus } from "./Button";

const cardShadow: any = Platform.OS === "web" ? { boxShadow: shadow.sm.web } : shadow.sm.native;

/* ---------------- Card ---------------- */
export type CardProps = {
  children: React.ReactNode;
  title?: string;
  action?: { label: string; onPress: () => void; testID?: string };
  padding?: "none" | "md" | "lg";
  onPress?: () => void;
  style?: ViewStyle | ViewStyle[];
  testID?: string;
  nativeID?: string;
  accessibilityLabel?: string;
};
export function Card({ children, title, action, padding = "md", onPress, style, testID, nativeID, accessibilityLabel }: CardProps) {
  const pad = padding === "none" ? 0 : padding === "md" ? space[4] : space[6];
  const base: ViewStyle = {
    backgroundColor: color.bg.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border.subtle,
    padding: pad, gap: space[3],
  };
  const header = (title || action) ? (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: space[2], paddingHorizontal: padding === "none" ? space[4] : 0, paddingTop: padding === "none" ? space[4] : 0 }}>
      {!!title && <Text accessibilityRole="header" style={[type.h3, { color: color.text.primary, flexShrink: 1 }]}>{title}</Text>}
      {!!action && (
        <Pressable testID={action.testID} onPress={action.onPress} accessibilityRole="link"
          style={(s: any) => [{ minHeight: layout.minTouch, justifyContent: "center", paddingHorizontal: space[1] }, webFocus(!!s.focused)]}>
          <Text style={[type.label, { color: color.text.link }]}>{action.label}</Text>
        </Pressable>
      )}
    </View>
  ) : null;
  if (onPress) {
    return (
      <Pressable testID={testID} nativeID={nativeID} onPress={onPress} accessibilityRole="link" accessibilityLabel={accessibilityLabel}
        style={(s: any) => [base, cardShadow, s.hovered ? { borderColor: color.border.control } : null, webFocus(!!s.focused), style as any]}>
        {header}
        {children}
      </Pressable>
    );
  }
  return (
    <View testID={testID} nativeID={nativeID} accessibilityLabel={accessibilityLabel} style={[base, cardShadow, style as any]}>
      {header}
      {children}
    </View>
  );
}

/* ---------------- PageHeader ---------------- */
export function PageHeader({ title, subtitle, actions, breadcrumb, testID }: {
  title: string; subtitle?: string; actions?: React.ReactNode;
  breadcrumb?: { label: string; onPress?: () => void }[]; testID?: string;
}) {
  return (
    <View testID={testID} style={{ gap: space[1], marginBottom: space[6] }}>
      {!!breadcrumb?.length && (
        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: space[1] }} accessibilityRole={"navigation" as any} accessibilityLabel="Migas de pan">
          {breadcrumb.map((b, i) => (
            <View key={`${b.label}-${i}`} style={{ flexDirection: "row", alignItems: "center", gap: space[1] }}>
              {i > 0 && <Ionicons name="chevron-forward" size={14} color={color.text.muted} />}
              {b.onPress ? (
                <Pressable onPress={b.onPress} accessibilityRole="link" style={(s: any) => [{ minHeight: layout.minTouch, justifyContent: "center" }, webFocus(!!s.focused)]}>
                  <Text style={[type.label, { color: color.text.link }]}>{b.label}</Text>
                </Pressable>
              ) : (
                <Text style={[type.label, { color: color.text.muted }]}>{b.label}</Text>
              )}
            </View>
          ))}
        </View>
      )}
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: space[3] }}>
        <View style={{ flexShrink: 1, gap: space[1] }}>
          <Text accessibilityRole="header" aria-level={1} style={[type.h1, { color: color.text.primary }]}>{title}</Text>
          {!!subtitle && <Text style={[type.body, { color: color.text.muted }]}>{subtitle}</Text>}
        </View>
        {actions ? <View style={{ flexDirection: "row", gap: space[2], flexWrap: "wrap" }}>{actions}</View> : null}
      </View>
    </View>
  );
}

/* ---------------- KpiCard ---------------- */
export function KpiCard({ label, value, caption, tone = "neutral", icon, onPress, loading, testID, style }: {
  label: string; value: string; caption?: React.ReactNode;
  tone?: "neutral" | FeedbackTone; icon?: keyof typeof Ionicons.glyphMap; onPress?: () => void; loading?: boolean; testID?: string;
  /** S7: ajuste de tamaño en rejillas (p. ej. 2×2 en móvil). */
  style?: ViewStyle;
}) {
  const accent = tone === "neutral" ? color.border.subtle : color.feedback[tone].solid;
  return (
    <Card testID={testID} onPress={onPress} style={[{ flexGrow: 1, flexBasis: 200, borderLeftWidth: 4, borderLeftColor: accent }, style ?? {}]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
        {icon && <Ionicons name={icon} size={18} color={color.text.muted} />}
        <Text style={[type.label, { color: color.text.muted }]}>{label}</Text>
      </View>
      {loading ? <Skeleton width={120} height={32} /> : (
        <Text style={[type.amountLg, { color: color.text.primary }]} accessibilityLabel={`${label}: ${value}`}>{value}</Text>
      )}
      {caption ? (typeof caption === "string" ? <Text style={[type.caption, { color: color.text.muted }]}>{caption}</Text> : caption) : null}
    </Card>
  );
}

/* ---------------- Badge / ChargeStatusBadge / ReconciliationBadge ---------------- */
export function Badge({ label, tone = "neutral", icon, size = "md", testID, nowrap }: {
  label: string; tone?: FeedbackTone; icon?: string; size?: "sm" | "md"; testID?: string;
  /** S12-06 (S12-REV-07): el texto no parte en dos líneas (la celda debe darle el ancho). */
  nowrap?: boolean;
}) {
  const t = color.feedback[tone];
  const noWrapText: any = nowrap ? (Platform.OS === "web" ? { whiteSpace: "nowrap" } : {}) : null;
  return (
    <View testID={testID} style={{ flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", flexShrink: nowrap ? 0 : undefined, backgroundColor: t.bg, borderWidth: 1, borderColor: t.border, borderRadius: radius.pill, paddingHorizontal: size === "md" ? 10 : 8, paddingVertical: size === "md" ? 3 : 1 }}>
      {icon && <Ionicons name={icon as any} size={size === "md" ? 14 : 12} color={t.fg} accessibilityElementsHidden importantForAccessibility="no" />}
      <Text style={[type.caption, { color: t.fg }, noWrapText]} numberOfLines={nowrap ? 1 : undefined}>{label}</Text>
    </View>
  );
}

/** Traduce el enum del backend (ícono + texto + color). Un estado desconocido → "Sin estado" neutro. */
export function ChargeStatusBadge({ status, testID = "charge-status-badge", size = "md" }: { status?: string | null; testID?: string; size?: "sm" | "md" }) {
  return <StatusBadge status={status} map={chargeStatus as StatusMap} size={size} testID={testID} />;
}

/**
 * UI-PERSONAL (§3.1): estado traducido con etiqueta, tono e ícono a partir de un mapa de `theme/tokens`. Nunca solo
 * color ni el enum: un valor desconocido se ve como "Sin estado" neutro. Si el mapa dice `null`, no se pinta nada.
 */
export function StatusBadge({ status, map, size = "md", testID }: {
  status?: string | null; map: StatusMap; size?: "sm" | "md"; testID?: string;
}) {
  const s = statusInfo(status, map);
  if (!s) return null;
  return <Badge testID={testID} size={size} label={s.label} tone={s.tone} icon={s.icon} />;
}
export function ReconciliationBadge({ status, testID = "reconciliation-badge" }: { status?: string | null; testID?: string }) {
  const s = (status && (reconciliationStatus as any)[status]) as { tone: FeedbackTone; icon: string } | undefined;
  return <Badge testID={testID} label={reconciliationLabel(status)} tone={s?.tone ?? "neutral"} icon={s?.icon ?? "help-circle-outline"} size="sm" />;
}

/* ---------------- MoneyText ---------------- */
export function MoneyText({ amount, size = "md", tone = "default", strike, testID, style }: {
  amount: unknown; size?: "md" | "lg"; tone?: "default" | "debt" | "credit" | "muted"; strike?: boolean; testID?: string; style?: TextStyle;
}) {
  const c = tone === "debt" ? color.feedback.error.fg : tone === "credit" ? color.feedback.success.fg : tone === "muted" ? color.text.muted : color.text.primary;
  return (
    <Text testID={testID} style={[size === "lg" ? type.amountLg : type.amount, { color: c, textAlign: "right" }, strike ? { textDecorationLine: "line-through" } : null, style]}>
      {formatMoney(amount)}
    </Text>
  );
}

/* ---------------- ProgressBar ---------------- */
export function ProgressBar({ value, label, tone = "warning", maxWidth = 240 }: {
  value: number; label: string; tone?: FeedbackTone; maxWidth?: number;
}) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} aria-label={label}
      accessibilityValue={{ min: 0, max: 100, now: pct }}
      style={{ height: 6, maxWidth, width: "100%", borderRadius: radius.pill, backgroundColor: color.bg.sunken, overflow: "hidden" }}>
      <View style={{ width: `${pct}%`, height: "100%", backgroundColor: color.feedback[tone].fg }} />
    </View>
  );
}

/* ---------------- ListRow ---------------- */
export function ListRow({ title, subtitle, trailing, trailingSub, leadingIcon, leadingTone, onPress, selected, titleLines = 1, subtitleLines = 2, footer, testID, muted, last }: {
  title: string; subtitle?: string; trailing?: React.ReactNode; trailingSub?: React.ReactNode;
  leadingIcon?: keyof typeof Ionicons.glyphMap;
  /** S9-05: tono del ícono inicial (p. ej. error en "Necesitan atención"). */
  leadingTone?: FeedbackTone;
  onPress?: () => void; selected?: boolean;
  titleLines?: number; subtitleLines?: number; footer?: React.ReactNode; testID?: string; muted?: boolean; last?: boolean;
}) {
  const content = (
    <>
      {leadingIcon && (
        <View style={{ width: 36, height: 36, borderRadius: radius.md, backgroundColor: leadingTone ? color.feedback[leadingTone].bg : color.bg.sunken, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name={leadingIcon} size={18} color={leadingTone ? color.feedback[leadingTone].fg : color.text.secondary} accessibilityElementsHidden importantForAccessibility="no" />
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text numberOfLines={titleLines} style={[type.bodyStrong, { color: muted ? color.text.secondary : color.text.primary }]}>{title}</Text>
        {!!subtitle && <Text numberOfLines={subtitleLines} style={[type.caption, { color: color.text.muted }]}>{subtitle}</Text>}
        {footer}
      </View>
      <View style={{ alignItems: "flex-end", gap: 4 }}>
        {trailing}
        {trailingSub}
      </View>
    </>
  );
  const style: ViewStyle = {
    flexDirection: "row", alignItems: "center", gap: space[3], minHeight: 56, paddingVertical: space[3], paddingHorizontal: space[4],
    borderBottomWidth: last ? 0 : 1, borderBottomColor: color.border.subtle, backgroundColor: selected ? color.action.subtleBg : "transparent",
  };
  if (onPress) {
    return (
      <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!selected }}
        style={(s: any) => [style, s.hovered ? { backgroundColor: color.bg.sunken } : null, webFocus(!!s.focused)]}>
        {content}
      </Pressable>
    );
  }
  return <View testID={testID} style={style}>{content}</View>;
}

/** S7 (§D7.2): estado de tarea traducido (ícono + texto + tono). Desconocido → "Sin estado" neutro. */
export function TaskStatusBadge({ status, testID = "task-status-badge", size = "md" }: { status?: string | null; testID?: string; size?: "sm" | "md" }) {
  return <StatusBadge status={status} map={taskStatus as unknown as StatusMap} size={size} testID={testID} />;
}

/* ---------------- Tabs ---------------- */
export function Tabs<T extends string>({ value, onChange, items }: {
  value: T; onChange: (v: T) => void; items: { value: T; label: string; count?: number; testID?: string }[];
}) {
  return (
    // S5-REV-01: en pantallas angostas las pestañas se desplazan en horizontal en lugar de cortarse.
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, borderBottomWidth: 1, borderBottomColor: color.border.subtle }}
      contentContainerStyle={{ flexGrow: 1 }}>
    <View accessibilityRole="tablist" style={{ flexDirection: "row", gap: space[1] }}>
      {items.map((it) => {
        const active = it.value === value;
        return (
          <Pressable key={it.value} testID={it.testID} onPress={() => onChange(it.value)} accessibilityRole="tab"
            accessibilityState={{ selected: active }} aria-selected={active}
            style={(s: any) => [{ minHeight: layout.minTouch, paddingHorizontal: space[4], justifyContent: "center", flexShrink: 0, borderBottomWidth: 2, borderBottomColor: active ? color.action.primary : "transparent", marginBottom: -1 }, webFocus(!!s.focused)]}>
            <Text style={[type.label, { color: active ? color.action.primary : color.text.secondary }]}>
              {it.label}{typeof it.count === "number" ? ` (${it.count})` : ""}
            </Text>
          </Pressable>
        );
      })}
    </View>
    </ScrollView>
  );
}

/* ---------------- Skeleton ---------------- */
export function Skeleton({ width, height = 16, radius: r = radius.sm }: { width: number | string; height?: number; radius?: number }) {
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: width as any, height, borderRadius: r, backgroundColor: color.bg.sunken }} />;
}
