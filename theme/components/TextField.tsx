/**
 * TextField (S3-02). Label SIEMPRE visible arriba. Estados: default, focus, error (borde 2px error sólido +
 * aria-invalid), disabled/solo lectura. Tipos: text | email | password (mostrar/ocultar) | money | multiline.
 */
import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import { Platform, Pressable, Text, TextInput, TextInputProps, View } from "react-native";
import { color, layout, radius, space, type } from "../tokens";
import { webFocus } from "./Button";

export type TextFieldProps = Omit<TextInputProps, "style"> & {
  label: string;
  kind?: "text" | "email" | "password" | "money" | "multiline";
  helperText?: string;
  errorText?: string;
  successText?: string;
  warningText?: string;
  messageTestID?: string;
  required?: boolean;
  disabled?: boolean;
  tabularNums?: boolean;
};

export function TextField({
  label, kind = "text", helperText, errorText, successText, warningText, messageTestID, required, disabled, tabularNums, ...input
}: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  const [reveal, setReveal] = useState(false);
  const borderColor = errorText ? color.feedback.error.solid : focused ? color.border.focus : color.border.control;
  const id = input.nativeID ?? `tf-${label.replace(/\W+/g, "-")}`;
  return (
    <View style={{ gap: space[1] + 2 }}>
      <Text nativeID={`${id}-label`} style={[type.label, { color: color.text.primary }]}>
        {label}
        {required ? <Text style={{ color: color.feedback.error.fg }}> *</Text> : null}
      </Text>
      <View
        style={{
          flexDirection: "row",
          alignItems: kind === "multiline" ? "flex-start" : "center",
          minHeight: kind === "multiline" ? 96 : layout.controlHeight,
          borderRadius: radius.md,
          borderWidth: focused || errorText ? 2 : 1,
          borderColor,
          backgroundColor: disabled ? color.bg.sunken : color.bg.surface,
          paddingHorizontal: space[3],
        }}
      >
        {kind === "money" && <Text style={[type.body, { color: color.text.muted, marginRight: space[1] }]}>$</Text>}
        <TextInput
          {...input}
          nativeID={id}
          editable={!disabled}
          accessibilityLabel={label}
          aria-invalid={!!errorText}
          aria-readonly={disabled || undefined}
          placeholderTextColor={color.text.placeholder}
          secureTextEntry={kind === "password" && !reveal}
          keyboardType={kind === "email" ? "email-address" : kind === "money" ? "decimal-pad" : input.keyboardType}
          autoCapitalize={kind === "email" || kind === "password" ? "none" : input.autoCapitalize}
          multiline={kind === "multiline"}
          onFocus={(e) => { setFocused(true); input.onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); input.onBlur?.(e); }}
          style={[
            type.body,
            { flex: 1, color: color.text.primary, paddingVertical: space[2] + 2 },
            kind === "multiline" ? ({ minHeight: 80, textAlignVertical: "top" } as any) : null,
            kind === "money" || tabularNums ? ({ fontVariant: ["tabular-nums"] } as any) : null,
            Platform.OS === "web" ? ({ outlineStyle: "none" } as any) : null,
          ]}
        />
        {kind === "password" && (
          <Pressable
            testID={input.testID ? `${input.testID}-toggle` : undefined}
            onPress={() => setReveal((r) => !r)}
            accessibilityRole="button"
            accessibilityLabel={reveal ? "Ocultar contraseña" : "Mostrar contraseña"}
            // S3-17: objetivo real de 44×44 (hitSlop no aplica en web); márgenes negativos para no agrandar el campo.
            style={(s: any) => [{ width: layout.minTouch, height: layout.minTouch, marginRight: -space[3], marginVertical: -2, alignItems: "center", justifyContent: "center", borderRadius: radius.md }, webFocus(!!s.focused)]}
          >
            <Ionicons name={reveal ? "eye-off-outline" : "eye-outline"} size={20} color={color.text.muted} />
          </Pressable>
        )}
      </View>
      {errorText ? (
        <View testID={messageTestID} style={{ flexDirection: "row", gap: space[1], alignItems: "center" }} accessibilityLiveRegion="polite">
          <Ionicons name="alert-circle" size={14} color={color.feedback.error.fg} />
          <Text style={[type.caption, { color: color.feedback.error.fg }]}>{errorText}</Text>
        </View>
      ) : warningText ? (
        <View testID={messageTestID} style={{ flexDirection: "row", gap: space[1], alignItems: "center" }} accessibilityLiveRegion="polite">
          <Ionicons name="warning" size={14} color={color.feedback.warning.fg} />
          <Text style={[type.caption, { color: color.feedback.warning.fg }]}>{warningText}</Text>
        </View>
      ) : successText ? (
        <View testID={messageTestID} style={{ flexDirection: "row", gap: space[1], alignItems: "center" }} accessibilityLiveRegion="polite">
          <Ionicons name="checkmark-circle" size={14} color={color.feedback.success.fg} />
          <Text style={[type.caption, { color: color.feedback.success.fg }]}>{successText}</Text>
        </View>
      ) : helperText ? (
        <Text style={[type.caption, { color: color.text.muted }]}>{helperText}</Text>
      ) : null}
    </View>
  );
}
