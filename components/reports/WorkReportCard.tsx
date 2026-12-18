// components/reports/WorkReportCard.tsx — S8-03 (§D8.2): entrada al reporte de trabajo para el comité desde
// Reportes (toda la empresa). Elige el condominio y abre board-report; no rediseña reports.tsx.
import { Button, Card, color, layout, Select, space, type } from "@/theme";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { Text, useWindowDimensions, View } from "react-native";

export function WorkReportCard({ boards, orgId }: { boards: Record<string, string>; orgId: string }) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const mobile = width < layout.breakpointMobile;
  const options = Object.entries(boards).map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, "es"));
  const [boardId, setBoardId] = useState("");
  const chosen = boardId || options[0]?.value || "";
  return (
    <Card title="Reporte de trabajo para el comité" testID="reports-work-report">
      <View style={{ gap: space[3] }}>
        <Text style={[type.body, { color: color.text.secondary }]}>
          Lo que se hizo en un condominio durante un periodo, con fotos del antes y del después, listo para imprimir o enviar.
        </Text>
        <View style={{ flexDirection: mobile ? "column" : "row", alignItems: mobile ? "stretch" : "flex-end", gap: space[3] }}>
          <View style={{ flex: mobile ? undefined : 1, maxWidth: mobile ? undefined : 360 }}>
            <Select testID="reports-work-report-board" label="Condominio" value={chosen} options={options} onChange={setBoardId}
              placeholder="Sin condominios" />
          </View>
          <Button testID="reports-work-report-open" label="Ver reporte" icon="document-text-outline" disabled={!chosen} fullWidth={mobile}
            onPress={() => router.push({ pathname: "/(company)/board-report", params: { boardId: chosen, orgId, boardName: boards[chosen] ?? "" } } as any)} />
        </View>
      </View>
    </Card>
  );
}
