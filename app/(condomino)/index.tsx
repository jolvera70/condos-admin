// app/(condomino)/index.tsx
// S3-07 (D-3 + D-6): Inicio del condómino, "cuánto debo y cómo pago". Cada tarjeta carga, falla y reintenta
// por separado (Promise.allSettled): una tarjeta con error no oculta las demás. El saldo sale de
// /billing/account-statement/summary (S3-05) y la CLABE y la referencia SOLO de payment-info (S3-04), con el
// boardId/unitId de /board/units/mine (nunca de la URL). Nada se persiste.
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Platform, Text, useWindowDimensions, View } from "react-native";
import { PayInstructions } from "../../components/PayInstructions";
import { apiAuth } from "../../lib/api";
import { pickSelectedUnit, useMyUnits, useSelectedUnitStore } from "../../lib/condomino";
import { getPaymentInfo } from "../../lib/paymentInfo";
import { useApp } from "../../lib/store";
import type { AccountStatement, ChargeDto, PaymentInfo, StatementSummary } from "../../lib/types/api";
import {
  Badge, Banner, Button, Card, ChargeStatusBadge, EmptyState, ErrorState, ListRow, LoadingState, MoneyText,
  Screen, Skeleton, color, daysUntil, formatDate, formatMoney, greetingName, layout, radius, relativeDue,
  space, timeAgo, toNumber, type, useToast,
} from "@/theme";

type Block<T> = { loading: boolean; error: boolean; data: T | null };
const idle = <T,>(): Block<T> => ({ loading: true, error: false, data: null });

type Announcement = { id: string; title: string; createdAt?: string | null };

const remaining = (c: ChargeDto) => toNumber(c.amount) - toNumber(c.paidAmount);
const isOverdue = (c: ChargeDto, now: number) =>
  c.status === "OVERDUE" || ((c.status === "PENDING" || c.status === "PARTIALLY_PAID") && !!c.dueDate && new Date(c.dueDate).getTime() < now);

async function copyText(text: string): Promise<boolean> {
  try {
    if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export default function CondominoInicio() {
  const router = useRouter();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const isMobile = width < layout.breakpointMobile;
  const { me } = useApp();
  const { units, loading: unitsLoading, error: unitsError, reload: reloadUnits } = useMyUnits();
  const selectedId = useSelectedUnitStore((s) => s.unitId);
  const unit = pickSelectedUnit(units, selectedId);

  const [summary, setSummary] = useState<Block<StatementSummary>>(idle());
  const [pending, setPending] = useState<Block<ChargeDto[]>>(idle());
  const [pay, setPay] = useState<Block<PaymentInfo>>(idle());
  const [news, setNews] = useState<Block<Announcement[]>>(idle());

  const q = unit ? `orgId=${encodeURIComponent(unit.orgId)}&unitId=${encodeURIComponent(unit.id)}` : "";

  const loadSummary = useCallback(async () => {
    if (!unit) return;
    setSummary(idle());
    try {
      setSummary({ loading: false, error: false, data: (await apiAuth(`/billing/account-statement/summary?${q}`, "GET")) as StatementSummary });
    } catch {
      setSummary({ loading: false, error: true, data: null });
    }
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadPending = useCallback(async () => {
    if (!unit) return;
    setPending(idle());
    try {
      const st = (await apiAuth(`/billing/account-statement?${q}&order=asc&chargesSize=20&paymentsSize=1`, "GET")) as AccountStatement;
      const now = Date.now();
      const list = (st?.charges ?? [])
        .filter((c) => c.status !== "CANCELLED" && c.status !== "PAID" && remaining(c) > 0)
        .sort((a, b) => Number(isOverdue(b, now)) - Number(isOverdue(a, now))
          || new Date(a.dueDate ?? 0).getTime() - new Date(b.dueDate ?? 0).getTime())
        .slice(0, 3);
      setPending({ loading: false, error: false, data: list });
    } catch {
      setPending({ loading: false, error: true, data: null });
    }
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadPay = useCallback(async () => {
    if (!unit) return;
    setPay(idle());
    try {
      setPay({ loading: false, error: false, data: await getPaymentInfo(unit.boardId) });
    } catch {
      setPay({ loading: false, error: true, data: null });
    }
  }, [unit?.boardId]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadNews = useCallback(async () => {
    if (!unit) return;
    setNews(idle());
    try {
      const raw = await apiAuth(`/board/boards/${encodeURIComponent(unit.boardId)}/announcements`, "GET");
      const list: Announcement[] = (Array.isArray(raw) ? raw : (raw as any)?.content ?? [])
        .map((a: any) => ({ id: String(a.id), title: String(a.title ?? ""), createdAt: a.createdAt ?? null }))
        .sort((a: Announcement, b: Announcement) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime())
        .slice(0, 2);
      setNews({ loading: false, error: false, data: list });
    } catch {
      setNews({ loading: false, error: true, data: null });
    }
  }, [unit?.boardId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (unitsLoading || !unit) return;
    // Independientes: allSettled para que una falla no detenga a las demás.
    Promise.allSettled([loadSummary(), loadPending(), loadPay(), loadNews()]);
  }, [unitsLoading, unit?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const first = greetingName(me as any);
  const greeting = first ? `Hola, ${first}` : "Hola";

  const goPay = () => {
    if (Platform.OS === "web" && typeof document !== "undefined") {
      const el = document.getElementById("pay-card");
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
      (el as any)?.focus?.();
    }
  };

  const reference = useMemo(() => {
    const refs = pay.data?.references ?? [];
    return refs.find((r) => r.unitId === unit?.id)?.reference ?? refs[0]?.reference;
  }, [pay.data, unit?.id]);

  const copy = async (text: string, what: "CLABE" | "Referencia") => {
    const ok = await copyText(text);
    toast.show(ok ? `${what} copiada` : "No pudimos copiar; mantén presionado el dato para copiarlo.", ok ? "success" : "error");
  };

  if (unitsLoading) {
    return <Screen><Skeleton width={220} height={32} /><View style={{ height: space[6] }} /><Card padding="lg"><LoadingState rows={2} /></Card></Screen>;
  }
  if (unitsError) {
    return <Screen><Card><ErrorState message="No pudimos cargar tu unidad." onRetry={reloadUnits} /></Card></Screen>;
  }
  if (!unit) {
    return (
      <Screen>
        <Text testID="home-greeting" accessibilityRole="header" style={[type.h1, { color: color.text.primary, marginBottom: space[6] }]}>{greeting}</Text>
        <Card><EmptyState icon="home-outline" title="Todavía no tienes una unidad asignada"
          description="Pide a la administración de tu condominio que te vincule a tu unidad." /></Card>
      </Screen>
    );
  }

  /* ---------------- Héroe ---------------- */
  const s = summary.data;
  const balance = toNumber(s?.balance);
  const overdue = toNumber(s?.overdue);
  const credit = toNumber(s?.creditBalance);
  const overdueCount = s?.overdueCount ?? 0;
  const tone = overdueCount > 0 || overdue > 0 ? "error" : balance > 0 ? "warning" : "success";
  const days = daysUntil(s?.nextDue?.dueDate);
  const hero = (
    <Card testID="balance-hero" padding="lg" style={{ borderLeftWidth: 4, borderLeftColor: summary.data ? color.feedback[tone].solid : color.border.subtle }}>
      {summary.loading ? (
        <View style={{ gap: space[3] }}>
          <Skeleton width={120} height={14} /><Skeleton width={220} height={48} />
          <View style={{ flexDirection: "row", gap: space[4] }}><Skeleton width={90} /><Skeleton width={90} /><Skeleton width={90} /></View>
        </View>
      ) : summary.error ? (
        <ErrorState compact message="No pudimos cargar tu saldo." onRetry={loadSummary} />
      ) : (
        <View style={{ gap: space[4] }}>
          <View style={{ flexDirection: isMobile ? "column" : "row", gap: space[4], alignItems: isMobile ? "stretch" : "center" }}>
            <View style={{ flex: 1, gap: space[2] }}>
              <Text style={[type.label, { color: color.text.secondary }]}>Saldo pendiente</Text>
              {/* Monto héroe: 40/48 en escritorio y 34/40 en móvil (especificación de Diseño) */}
              <Text testID="balance-amount" style={[type.amountLg, isMobile ? { fontSize: 34, lineHeight: 40 } : { fontSize: 40, lineHeight: 48 }, { color: color.text.primary }]}>
                {formatMoney(balance)}
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space[2] }}>
                {overdueCount > 0 && (
                  <Badge testID="balance-overdue-badge" tone="error" icon="alert-circle"
                    label={`${overdueCount} ${overdueCount === 1 ? "cargo vencido" : "cargos vencidos"}`} />
                )}
                {balance === 0 && <Badge tone="success" icon="checkmark-circle" label="Estás al día" />}
                {!!s?.nextDue && days !== null && days >= 0 && (
                  <Text testID="balance-next-due" style={[type.body, { color: color.text.secondary, flexShrink: 1 }]}>
                    {s.nextDue.concept} <Text style={type.bodyStrong}>{relativeDue(s.nextDue.dueDate)}</Text> ({formatDate(s.nextDue.dueDate)})
                  </Text>
                )}
              </View>
              {balance === 0 && credit > 0 && (
                <Text style={[type.body, { color: color.feedback.success.fg }]}>Tienes {formatMoney(credit)} a favor; se aplicará a tu próxima cuota.</Text>
              )}
            </View>
            <View style={{ gap: space[2], alignItems: isMobile ? "stretch" : "flex-end" }}>
              {balance > 0 && <Button testID="balance-how-to-pay" label="Cómo pagar" icon="card-outline" onPress={goPay} fullWidth={isMobile} />}
              <Button label="Ver estado de cuenta" variant="ghost" onPress={() => router.push("/(condomino)/mis-pagos" as any)} fullWidth={isMobile} />
            </View>
          </View>
          <View style={{ flexDirection: "row", gap: isMobile ? space[3] : space[4], borderTopWidth: 1, borderTopColor: color.border.subtle, paddingTop: space[3] }}>
            {[
              { label: "Vencido", value: overdue, id: "balance-breakdown-overdue", danger: overdue > 0 },
              { label: "Por vencer", value: toNumber(s?.upcoming), id: "balance-breakdown-upcoming", danger: false },
              { label: "Saldo a favor", value: credit, id: "balance-breakdown-credit", danger: false },
            ].map((k) => (
              <View key={k.id} style={{ flex: 1, minWidth: 0 }}>
                <Text style={[type.caption, { color: color.text.muted }]}>{k.label}</Text>
                <Text testID={k.id} style={[type.amount, { color: k.danger ? color.feedback.error.fg : color.text.primary }]}>{formatMoney(k.value)}</Text>
              </View>
            ))}
          </View>
        </View>
      )}
    </Card>
  );

  /* ---------------- Cargos pendientes ---------------- */
  const now = Date.now();
  const pendingCard = (
    <Card testID="home-pending-charges" title="Cargos pendientes" padding="none"
      action={{ label: "Ver todo", onPress: () => router.push("/(condomino)/mis-pagos" as any) }}>
      {pending.loading ? <LoadingState rows={3} /> : pending.error ? (
        <ErrorState compact message="No pudimos cargar tus cargos." onRetry={loadPending} />
      ) : (pending.data ?? []).length === 0 ? (
        <EmptyState compact icon="checkmark-done-outline" title="No tienes cargos pendientes" />
      ) : (
        (pending.data ?? []).map((c, i, arr) => (
          <ListRow key={c.id} last={i === arr.length - 1} title={c.concept} titleLines={isMobile ? 2 : 1}
            subtitle={[c.dueDate ? `${isOverdue(c, now) ? "Venció" : "Vence"} el ${formatDate(c.dueDate)}` : "",
              c.status === "PARTIALLY_PAID" ? `pagaste ${formatMoney(c.paidAmount)} de ${formatMoney(c.amount)}` : ""].filter(Boolean).join(" · ")}
            trailing={<MoneyText amount={remaining(c)} />}
            trailingSub={<ChargeStatusBadge status={isOverdue(c, now) ? "OVERDUE" : c.status} />} />
        ))
      )}
    </Card>
  );

  /* ---------------- Cómo pagar ---------------- */
  const p = pay.data;
  const recentlyUpdated = !!p?.updatedAt && (now - new Date(p.updatedAt).getTime()) < 30 * 86_400_000;
  const payCard = (
    <Card testID="pay-card" nativeID="pay-card" title="Cómo pagar" padding="lg">
      {pay.loading ? <LoadingState variant="fields" rows={4} /> : pay.error ? (
        <ErrorState compact message="No pudimos cargar los datos de pago." onRetry={loadPay} />
      ) : !p?.configured ? (
        <EmptyState testID="pay-empty" compact icon="card-outline" title="Tu administración aún no ha publicado sus datos de pago."
          description="Pregunta a tu administración cómo pagar tu cuota." />
      ) : (
        <View style={{ gap: space[3] }}>
          <Text style={[type.body, { color: color.text.secondary }]}>Transfiere a la cuenta del condominio y usa tu referencia para que identifiquen tu pago.</Text>
          <PayInstructions bankName={p.bankName} accountHolder={p.accountHolder} clabe={p.clabe} reference={reference}
            instructions={p.instructions}
            onCopyClabe={() => copy(p.clabe ?? "", "CLABE")}
            onCopyReference={() => reference && copy(reference, "Referencia")} />
          {recentlyUpdated && <Text style={[type.caption, { color: color.text.muted }]}>Datos actualizados el {formatDate(p.updatedAt)}</Text>}
          <Banner tone="info" message="Después de transferir, envía tu comprobante a la administración. Tu pago se refleja cuando lo confirman." />
        </View>
      )}
    </Card>
  );

  /* ---------------- Comunicados ---------------- */
  const newsCard = (
    <Card testID="home-announcements" title="Comunicados recientes" padding="none"
      action={{ label: "Ver todos", onPress: () => router.push("/(condomino)/comunicados" as any) }}>
      {news.loading ? <LoadingState rows={2} /> : news.error ? (
        <ErrorState compact message="No pudimos cargar los comunicados." onRetry={loadNews} />
      ) : (news.data ?? []).length === 0 ? (
        <EmptyState compact icon="megaphone-outline" title="No hay comunicados recientes" />
      ) : (
        (news.data ?? []).map((a, i, arr) => (
          <ListRow key={a.id} last={i === arr.length - 1} title={a.title} subtitle={timeAgo(a.createdAt)}
            onPress={() => router.push("/(condomino)/comunicados" as any)} />
        ))
      )}
    </Card>
  );

  /* ---------------- Accesos rápidos ---------------- */
  const quick = [
    { id: "quick-reserve", label: "Reservar área común", icon: "calendar-outline" as const, route: "/(condomino)/reservas" },
    { id: "quick-incident", label: "Reportar incidencia", icon: "construct-outline" as const, route: "/(condomino)/incidencias" },
    { id: "quick-finances", label: "Finanzas del condominio", icon: "pie-chart-outline" as const, route: "/(condomino)/finanzas" },
  ];
  const quickRow = (
    <View style={{ flexDirection: "row", gap: isMobile ? space[2] : space[4], flex: 1 }}>
      {quick.map((qk) => (
        <Card key={qk.id} testID={qk.id} onPress={() => router.push(qk.route as any)} accessibilityLabel={qk.label}
          style={{ flex: 1, minHeight: 112, justifyContent: "center", padding: isMobile ? space[3] : space[4] }}>
          <View style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: color.action.subtleBg, alignItems: "center", justifyContent: "center" }}>
            <Ionicons name={qk.icon} size={20} color={color.action.primary} />
          </View>
          <Text style={[type.label, { color: color.text.primary }]}>{qk.label}</Text>
        </Card>
      ))}
    </View>
  );

  return (
    <Screen>
      <View style={{ gap: space[1], marginBottom: space[6] }}>
        <Text testID="home-greeting" accessibilityRole="header" aria-level={1} style={[type.h1, { color: color.text.primary }]}>{greeting}</Text>
        <Text style={[type.body, { color: color.text.muted }]}>{unit.identifier}</Text>
      </View>
      <View style={{ gap: space[6] }}>
        {hero}
        {isMobile ? (
          <>
            {pendingCard}
            {payCard}
            {newsCard}
            {quickRow}
          </>
        ) : (
          <>
            <View style={{ flexDirection: "row", gap: space[6], alignItems: "flex-start" }}>
              <View style={{ flex: 1.4 }}>{pendingCard}</View>
              <View style={{ flex: 1 }}>{payCard}</View>
            </View>
            <View style={{ flexDirection: "row", gap: space[6], alignItems: "flex-start" }}>
              <View style={{ flex: 1 }}>{newsCard}</View>
              <View style={{ flex: 1, flexDirection: "row" }}>{quickRow}</View>
            </View>
          </>
        )}
      </View>
    </Screen>
  );
}
