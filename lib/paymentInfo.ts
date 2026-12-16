// lib/paymentInfo.ts
// S3-04 / S3-07: cliente de datos de pago. No se persiste nada (ni AsyncStorage ni localStorage): solo memoria.
import { apiAuth } from "./api";
import type { PaymentInfo, PaymentInfoInput } from "./types/api";

export function getPaymentInfo(boardId: string): Promise<PaymentInfo> {
  return apiAuth(`/board/boards/${encodeURIComponent(boardId)}/payment-info`, "GET") as Promise<PaymentInfo>;
}

export function savePaymentInfo(boardId: string, input: PaymentInfoInput): Promise<PaymentInfo> {
  return apiAuth(`/board/boards/${encodeURIComponent(boardId)}/payment-info`, "PUT", input) as Promise<PaymentInfo>;
}

/** Extrae {message, field} de un 400 del backend; nunca se muestra e.message crudo. */
export function fieldError(e: any): { field?: string; message?: string } | null {
  if (e?.status !== 400) return null;
  try {
    const body = JSON.parse(String(e?.message ?? ""));
    if (body && typeof body.message === "string") return { field: body.field, message: body.message };
  } catch {
    // cuerpo no JSON
  }
  return {};
}
