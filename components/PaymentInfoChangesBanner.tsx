// components/PaymentInfoChangesBanner.tsx
// S3-SEC-02: aviso en el panel del administrador cuando la CLABE o el titular de algún condominio cambió en
// los últimos 7 días, para que otra persona de la administración detecte un cambio malicioso.
import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { apiAuth } from "../lib/api";
import { Banner, formatDate, space } from "@/theme";

type RecentChange = { boardId: string; boardName?: string | null; at: string; last4: string };

export function PaymentInfoChangesBanner({ orgId }: { orgId: string }) {
  const [changes, setChanges] = useState<RecentChange[]>([]);
  useEffect(() => {
    if (!orgId) return;
    let alive = true;
    apiAuth(`/board/payment-info/recent-changes?orgId=${encodeURIComponent(orgId)}`, "GET")
      .then((list) => { if (alive) setChanges(Array.isArray(list) ? (list as RecentChange[]) : []); })
      .catch((e) => {
        // El aviso es complementario: si falla no se bloquea el panel, pero queda registrado.
        console.warn("No se pudieron cargar los cambios recientes de datos de pago", e?.status);
      });
    return () => { alive = false; };
  }, [orgId]);
  if (!changes.length) return null;
  return (
    <View testID="payment-info-changes-banner" style={{ gap: space[2], marginBottom: space[4] }}>
      {changes.slice(0, 3).map((c) => (
        <Banner key={c.boardId} tone="warning" title="Cambio de datos de pago"
          message={`La CLABE de ${c.boardName || "un condominio"} cambió el ${formatDate(c.at)}. Termina en ****${c.last4}. Si no lo reconoces, revísalo de inmediato.`} />
      ))}
    </View>
  );
}
