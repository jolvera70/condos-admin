// components/privacy/PrivacyDocument.tsx
// S12-04 (Diseño §3.2): el texto del aviso de privacidad (content/avisoPrivacidad.ts) con los placeholders [[…]]
// resaltados, para que nadie lo publique a medias. Lo usan la pantalla pública y PrivacyGate.
import React from "react";
import { Text, View } from "react-native";
import { PRIVACY_SECTIONS, PRIVACY_UPDATED_AT, PRIVACY_VERSION, isDraftVersion, splitPlaceholders, type PrivacySection } from "@/content/avisoPrivacidad";
import { Banner, color, radius, space, type } from "@/theme";

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export function longDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} de ${MONTHS[(m || 1) - 1]} de ${y}`;
}

const para = [type.body, { color: color.text.primary, lineHeight: 26, maxWidth: 680 }];

function Rich({ text }: { text: string }) {
  return (
    <Text style={para}>
      {splitPlaceholders(text).map((p, i) => p.placeholder ? (
        <Text key={i} testID="privacy-placeholder"
          style={{ backgroundColor: color.feedback.warning.bg, color: color.feedback.warning.fg, borderRadius: radius.sm, fontFamily: type.bodyStrong.fontFamily }}>
          {p.text}
        </Text>
      ) : <Text key={i}>{p.text}</Text>)}
    </Text>
  );
}

export function PrivacySectionView({ s, onLayoutY }: { s: PrivacySection; onLayoutY?: (y: number) => void }) {
  return (
    <View nativeID={`privacy-${s.id}`} onLayout={onLayoutY ? (e) => onLayoutY(e.nativeEvent.layout.y) : undefined} style={{ gap: space[3] }}>
      <Text accessibilityRole="header" aria-level={2} style={[type.h2, { color: color.text.primary }]}>{s.title}</Text>
      {s.paragraphs.map((p, i) => <Rich key={`p${i}`} text={p} />)}
      {s.bullets?.length ? (
        <View style={{ gap: space[2], paddingLeft: space[2] }}>
          {s.bullets.map((b, i) => (
            <View key={`b${i}`} style={{ flexDirection: "row", gap: space[2] }}>
              <Text style={para} accessibilityElementsHidden importantForAccessibility="no">•</Text>
              <View style={{ flex: 1 }}><Rich text={b} /></View>
            </View>
          ))}
        </View>
      ) : null}
      {s.after?.map((p, i) => <Rich key={`a${i}`} text={p} />)}
    </View>
  );
}

/** Encabezado: versión, fecha y banner de borrador. */
export function PrivacyMeta() {
  return (
    <View style={{ gap: space[3] }}>
      <Text style={[type.caption, { color: color.text.muted }]}>
        Versión {PRIVACY_VERSION} · Última actualización: {longDate(PRIVACY_UPDATED_AT)}
      </Text>
      {isDraftVersion() && (
        <View testID="privacy-draft"><Banner tone="warning" message="Borrador. Este texto está pendiente de revisión legal." /></View>
      )}
    </View>
  );
}

export function PrivacyBody({ onSectionY }: { onSectionY?: (id: string, y: number) => void }) {
  return (
    <View style={{ gap: space[8] }}>
      {PRIVACY_SECTIONS.map((s) => <PrivacySectionView key={s.id} s={s} onLayoutY={onSectionY ? (y) => onSectionY(s.id, y) : undefined} />)}
    </View>
  );
}
