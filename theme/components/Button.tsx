/**
 * Button / IconButton (S3-02, sistema "Cantera e Índigo").
 * Variantes: primary | secondary | ghost | danger. Tamaños: md (44px) | sm (36px + hitSlop → 44).
 * Estados: hover (web), pressed, foco visible (anillo índigo-500), disabled, loading.
 */
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { ActivityIndicator, Platform, Pressable, Text, View } from "react-native";
import { color, focusRing, layout, radius, space, type } from "../tokens";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

export type ButtonProps = {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: "md" | "sm";
  icon?: keyof typeof Ionicons.glyphMap;
  iconPosition?: "left" | "right";
  loading?: boolean;
  loadingLabel?: string;
  disabled?: boolean;
  fullWidth?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  tone?: "default" | "danger"; // ghost en rojo (p. ej. "Rechazar", "Cerrar sesión")
};

const variantStyle = {
  primary: { bg: color.action.primary, bgHover: color.action.primaryHover, bgPressed: color.action.primaryPressed, fg: color.text.onPrimary, border: "transparent" },
  secondary: { bg: color.action.secondaryBg, bgHover: color.action.subtleBg, bgPressed: color.action.subtleBg, fg: color.action.primary, border: color.action.secondaryBorder },
  ghost: { bg: "transparent", bgHover: color.action.subtleBg, bgPressed: color.action.subtleBg, fg: color.action.primary, border: "transparent" },
  danger: { bg: color.action.danger, bgHover: color.feedback.error.fg, bgPressed: color.feedback.error.fg, fg: color.text.onPrimary, border: "transparent" },
} as const;

export const webFocus = (focused: boolean): any =>
  Platform.OS === "web" ? (focused ? { boxShadow: focusRing.web, outlineStyle: "none" } : { outlineStyle: "none" }) : null;

export function Button({
  label, onPress, variant = "primary", size = "md", icon, iconPosition = "left",
  loading, loadingLabel, disabled, fullWidth, accessibilityLabel, testID, tone = "default",
}: ButtonProps) {
  const v = variantStyle[variant];
  const fg = tone === "danger" && variant === "ghost" ? color.feedback.error.fg : v.fg;
  const isDisabled = !!(disabled || loading);
  const h = size === "md" ? layout.controlHeight : layout.controlHeightSm;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, busy: !!loading }}
      hitSlop={size === "sm" ? (layout.minTouch - h) / 2 : 0}
      style={(state: any) => [
        {
          minHeight: h,
          paddingHorizontal: size === "md" ? space[5] : space[3],
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: isDisabled ? "transparent" : v.border,
          backgroundColor: isDisabled ? color.action.disabledBg : state.pressed ? v.bgPressed : state.hovered ? v.bgHover : v.bg,
          flexDirection: iconPosition === "left" ? "row" : "row-reverse",
          alignItems: "center",
          justifyContent: "center",
          gap: space[2],
          alignSelf: fullWidth ? "stretch" : "flex-start",
        },
        webFocus(!!state.focused),
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={color.action.disabledText} />
      ) : icon ? (
        <Ionicons name={icon} size={18} color={isDisabled ? color.action.disabledText : fg} />
      ) : null}
      <Text style={[type.label, { color: isDisabled ? color.action.disabledText : fg }]}>
        {loading && loadingLabel ? loadingLabel : label}
      </Text>
    </Pressable>
  );
}

/** IconButton: solo ícono, 44×44, accessibilityLabel OBLIGATORIO. */
export function IconButton({ icon, onPress, accessibilityLabel, badge, testID, bordered = true, iconColor }: {
  icon: keyof typeof Ionicons.glyphMap; onPress?: () => void; accessibilityLabel: string; badge?: number;
  testID?: string; bordered?: boolean; iconColor?: string;
}) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={(state: any) => [
        {
          width: layout.minTouch, height: layout.minTouch, borderRadius: radius.pill, alignItems: "center", justifyContent: "center",
          backgroundColor: state.hovered ? color.bg.sunken : bordered ? color.bg.surface : "transparent",
          borderWidth: bordered ? 1 : 0, borderColor: color.border.subtle,
        },
        webFocus(!!state.focused),
      ]}
    >
      <Ionicons name={icon} size={20} color={iconColor ?? color.text.secondary} />
      {!!badge && (
        <View style={{ position: "absolute", top: 6, right: 6, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: color.feedback.error.solid, alignItems: "center", justifyContent: "center", paddingHorizontal: 3 }}>
          <Text style={[type.caption, { color: color.text.onPrimary, lineHeight: 14 }]}>{badge > 9 ? "9+" : badge}</Text>
        </View>
      )}
    </Pressable>
  );
}
