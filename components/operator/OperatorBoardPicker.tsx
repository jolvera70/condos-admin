// components/operator/OperatorBoardPicker.tsx — UI-PERSONAL (OC-5, §3.1): botón con el condominio elegido y menú
// para cambiarlo. Primero los condominios con tareas del operativo (briefcase) y luego los demás, A–Z.
import React, { useRef, useState } from "react";
import { Dimensions, Text, View, useWindowDimensions } from "react-native";
import { Button, Menu, color, layout, space, type } from "@/theme";
import type { OperatorBoards } from "./useOperatorBoards";

export function OperatorBoardPicker({ ob, testID = "op-board-picker" }: { ob: OperatorBoards; testID?: string }) {
  const [open, setOpen] = useState<{ top: number; left: number } | null | "sheet">(null);
  const anchor = useRef<View | null>(null);
  const { width } = useWindowDimensions();
  const mobile = width < layout.breakpointMobile;
  const name = ob.board?.name ?? "Condominio";
  if (ob.boards.length === 0) return null;
  if (ob.boards.length === 1) {
    return <Text testID={testID} style={[type.label, { color: color.text.secondary, alignSelf: "center" }]}>{name}</Text>;
  }
  const show = () => {
    const node: any = anchor.current;
    if (mobile || !node?.measureInWindow) { setOpen("sheet"); return; }
    node.measureInWindow((x: number, y: number, w: number, h: number) => {
      const win = Dimensions.get("window");
      setOpen({ top: y + h + 4, left: Math.max(space[2], Math.min(x, win.width - 260 - space[2])) });
    });
  };
  return (
    <View ref={anchor} collapsable={false}>
      <Button testID={testID} icon="chevron-down" iconPosition="right" variant="secondary" label={name}
        accessibilityLabel={`Condominio: ${name}. Cambiar`} onPress={show} />
      <Menu visible={!!open} onClose={() => setOpen(null)} testID="op-board-menu"
        anchor={open === "sheet" ? "sheet" : "top-right"} at={open && open !== "sheet" ? open : undefined}
        items={ob.ordered.map(({ board, withTasks }) => ({
          label: board.name, testID: `op-board-${board.id}`,
          icon: board.id === ob.boardId ? "checkmark" : withTasks ? "briefcase-outline" : "business-outline",
          onPress: () => { setOpen(null); ob.setBoardId(board.id); },
        }))} />
    </View>
  );
}
