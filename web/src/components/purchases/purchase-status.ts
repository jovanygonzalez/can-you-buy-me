import { formatLongWeekday } from "@/lib/format";
import type { PurchaseStage } from "@/lib/mock/purchases";

/** En qué va una compra, en palabras. Lo usan Mi cuenta y Mis compras. */
export function purchaseStatus(
  stage: PurchaseStage,
  delivered: Date,
): { title: string; detail: string } {
  switch (stage) {
    case "falta-direccion":
      return {
        title: "Falta tu dirección",
        detail: "La necesitamos para enviarte la pieza.",
      };
    case "pago-en-proceso":
      return {
        title: "Pago en proceso",
        detail: "Te avisaremos por correo en cuanto salga tu envío.",
      };
    case "pago-rechazado":
      // Falta decir hasta cuándo se aparta la pieza: el plazo no está definido.
      return {
        title: "No pudimos hacer el cobro",
        detail: "Paga con otra tarjeta para que enviemos tu pieza.",
      };
    case "en-camino":
      return {
        title: "En camino",
        detail: `Llega el ${formatLongWeekday(delivered)}`,
      };
    case "entregada":
      return {
        title: "Entregada",
        detail: `La recibiste el ${formatLongWeekday(delivered)}`,
      };
  }
}
