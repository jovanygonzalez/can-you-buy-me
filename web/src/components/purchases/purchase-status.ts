import { formatLongWeekday } from "@/lib/format";
import type { Purchase } from "@/lib/purchases";

/** En qué va una compra, en palabras. Lo usan Mi cuenta y Mis compras. */
export function purchaseStatus({
  stage,
  dates: { delivered },
}: Pick<Purchase, "stage" | "dates">): { title: string; detail: string } {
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
    case "preparando-envio":
      return {
        title: "Preparando tu envío",
        detail: "Tu pago está listo. Te avisaremos por correo cuando salga.",
      };
    case "en-camino":
      return {
        title: "En camino",
        detail: delivered
          ? `Llega el ${formatLongWeekday(delivered)}`
          : "Tu pieza ya salió hacia tu dirección.",
      };
    case "entregada":
      return {
        title: "Entregada",
        detail: delivered
          ? `La recibiste el ${formatLongWeekday(delivered)}`
          : "Tu pieza ya llegó.",
      };
  }
}
