// components/PayInstructions.tsx
// S3-04 / S3-07: filas de "Cómo pagar" (banco, titular, CLABE agrupada, referencia e instrucciones). Las usan
// la tarjeta del Inicio del condómino y la vista previa en vivo de la pantalla de datos de pago del admin.
import React from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { color, formatClabeGroups, layout, radius, space, type, webFocus } from "@/theme";

type Row = { label: string; value: string; copy?: { a11y: string; onPress?: () => void; testID?: string }; testID?: string; mono?: boolean };

function CopyButton({ a11y, onPress, testID, decorative }: { a11y: string; onPress?: () => void; testID?: string; decorative?: boolean }) {
  if (decorative) {
    // Vista previa: botón decorativo, fuera del árbol de accesibilidad y no enfocable.
    return (
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden
        style={{ minHeight: layout.controlHeightSm, paddingHorizontal: space[3], borderRadius: radius.md, borderWidth: 1, borderColor: color.action.secondaryBorder, justifyContent: "center", backgroundColor: color.bg.surface }}>
        <Text style={[type.label, { color: color.action.primary }]}>Copiar</Text>
      </View>
    );
  }
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y} hitSlop={4}
      style={(s: any) => [{ minHeight: layout.controlHeightSm, minWidth: layout.minTouch, paddingHorizontal: space[3], borderRadius: radius.md, borderWidth: 1, borderColor: color.action.secondaryBorder, justifyContent: "center", alignItems: "center", backgroundColor: s.hovered ? color.action.subtleBg : color.bg.surface }, webFocus(!!s.focused)]}>
      <Text style={[type.label, { color: color.action.primary }]}>Copiar</Text>
    </Pressable>
  );
}

export function PayInstructions({ bankName, accountHolder, clabe, reference, referenceLabel = "Referencia", instructions, decorative, onCopyClabe, onCopyReference }: {
  bankName?: string; accountHolder?: string; clabe?: string; reference?: string; referenceLabel?: string; instructions?: string | null;
  decorative?: boolean; onCopyClabe?: () => void; onCopyReference?: () => void;
}) {
  const rows: Row[] = [
    { label: "Banco", value: bankName || "—", testID: "pay-bank" },
    { label: "Titular", value: accountHolder || "—", testID: "pay-holder" },
    { label: "CLABE", value: clabe ? formatClabeGroups(clabe) : "—", mono: true, testID: "pay-clabe", copy: clabe ? { a11y: "Copiar CLABE", onPress: onCopyClabe, testID: "copy-clabe" } : undefined },
  ];
  if (reference) rows.push({ label: referenceLabel, value: reference, mono: true, testID: "pay-reference", copy: { a11y: "Copiar referencia", onPress: onCopyReference, testID: "copy-reference" } });
  return (
    <View style={{ gap: space[2] }}>
      {rows.map((r) => (
        <View key={r.label} style={{ flexDirection: "row", alignItems: "center", gap: space[3], backgroundColor: color.bg.page, borderWidth: 1, borderColor: color.border.subtle, borderRadius: radius.md, paddingHorizontal: space[3], paddingVertical: space[2] + 2 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[type.caption, { color: color.text.muted }]}>{r.label}</Text>
            <Text testID={decorative ? undefined : r.testID} selectable
              style={[type.bodyStrong, { color: color.text.primary }, r.mono ? ({ fontVariant: ["tabular-nums"], letterSpacing: 0.3 } as any) : null, Platform.OS === "web" ? ({ wordBreak: "break-word" } as any) : null]}>
              {r.value}
            </Text>
          </View>
          {r.copy && <CopyButton a11y={r.copy.a11y} onPress={r.copy.onPress} testID={decorative ? undefined : r.copy.testID} decorative={decorative} />}
        </View>
      ))}
      {!!instructions && <Text style={[type.body, { color: color.text.secondary }]}>{instructions}</Text>}
    </View>
  );
}
