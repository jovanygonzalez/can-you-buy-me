import { CircleAlert, TrendingUp } from "lucide-react";

import { StatusStrip } from "@/components/live/status-strip";
import { formatPrice } from "@/lib/format";

type RejectionReason = "outpaced" | "closed" | "no-card";

interface BidRejectedProps {
  reason: RejectionReason;
  /** Precio actual según el servidor. */
  amount?: number;
}

function messageFor(reason: RejectionReason, amount?: number) {
  switch (reason) {
    case "outpaced":
      return {
        title: "Alguien pujó antes que tú",
        detail:
          amount === undefined
            ? "Tu puja no entró."
            : `Tu puja no entró. Ahora va en ${formatPrice(amount)}.`,
      };
    case "closed":
      return {
        title: "La subasta ya cerró",
        detail: "Tu puja llegó después del cierre y no se cobró nada.",
      };
    case "no-card":
      return {
        title: "Falta tu tarjeta",
        detail: "Agrega una tarjeta en Mi cuenta y vuelve a pujar.",
      };
  }
}

/** El servidor rechazó una puja que en pantalla parecía válida. */
export function BidRejected({ reason, amount }: BidRejectedProps) {
  const { title, detail } = messageFor(reason, amount);
  return (
    <div role="alert">
      <StatusStrip
        icon={reason === "outpaced" ? TrendingUp : CircleAlert}
        tone="danger"
      >
        <p>{title}</p>
        <p className="text-[15px] leading-[21px] font-normal">{detail}</p>
      </StatusStrip>
    </div>
  );
}
