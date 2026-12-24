import type { ReactNode } from "react";

import { useMarket } from "@/components/market-context";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

interface BidRowProps {
  /** Número de postor dentro del círculo, o "Tú". */
  badge: ReactNode;
  name: string;
  /** Perfil público de quien pujó; sin valor, el nombre no es un enlace. */
  href?: string;
  /** "Hace 5 min" en vivo; "9:03 p.m." cuando ya cerró. */
  time: string;
  amount: number;
  mine?: boolean;
}

/** Una puja en el historial, en vivo o ya cerrado. */
export function BidRow({
  badge,
  name,
  href,
  time,
  amount,
  mine = false,
}: BidRowProps) {
  const { market } = useMarket();
  return (
    <li
      className={cn(
        "flex h-12 items-center gap-3 text-base",
        mine && "font-bold",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
          mine
            ? "bg-cybm-ink text-cybm-primary-ink"
            : "bg-cybm-mist text-cybm-muted",
        )}
      >
        {badge}
      </span>
      <span className="relative min-w-0 flex-1 leading-[22px]">
        {href ? (
          // El área para tocar incluye la hora.
          <a
            href={href}
            className="block truncate underline decoration-cybm-border-strong underline-offset-4 after:absolute after:inset-0 hover:decoration-current"
          >
            {name}
          </a>
        ) : (
          <span className="block truncate">{name}</span>
        )}
        <span className="block text-[13px] leading-[17px] font-normal text-cybm-muted">
          {time}
        </span>
      </span>
      <span>{formatPrice(amount, market)}</span>
    </li>
  );
}
