import { CircleAlert, TrendingUp } from "lucide-react";

import { StatusStrip } from "@/components/live/status-strip";
import { useMarket } from "@/components/market-context";
import { formatPrice } from "@/lib/format";
import type { RejectionReason } from "@/lib/live-auction";

interface BidRejectedProps {
  reason: RejectionReason;
  /** Precio actual según el servidor. */
  amount: number;
}

/** El servidor rechazó una puja que en pantalla parecía válida. */
export function BidRejected({ reason, amount }: BidRejectedProps) {
  const { market, t } = useMarket();
  const { title, detail } = t.rejected[reason];
  return (
    <div role="alert">
      <StatusStrip
        icon={reason === "outpaced" ? TrendingUp : CircleAlert}
        tone="danger"
      >
        <p>{title}</p>
        <p className="text-[15px] leading-[21px] font-normal">
          {detail(formatPrice(amount, market))}
        </p>
      </StatusStrip>
    </div>
  );
}
