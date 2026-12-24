import type { ReactNode } from "react";

import type { PieceInfo } from "@/components/profile/piece-info";
import { formatPrice, formatShortDateYear } from "@/lib/format";
import { cn } from "@/lib/utils";

interface Amount {
  label: string;
  value: number;
  /** El monto que ganó. */
  won: boolean;
}

interface PieceRowProps {
  piece: PieceInfo;
  closedAt: Date;
  amounts: [Amount, Amount];
  /** Franja con el resultado. */
  children: ReactNode;
}

/** Una pieza ya cerrada, con dos montos para comparar. */
export function PieceRow({
  piece,
  closedAt,
  amounts,
  children,
}: PieceRowProps) {
  return (
    <li className="grid grid-cols-[72px_minmax(0,1fr)_150px_150px_210px] items-center gap-x-6 gap-y-2 border-t border-cybm-border py-5 max-[900px]:grid-cols-[72px_minmax(0,1fr)_minmax(0,1fr)]">
      <span className="size-[72px] rounded-cybm bg-cybm-mist p-2">
        <img
          src={piece.photo.src}
          alt=""
          className="size-full object-contain"
        />
      </span>
      <div className="max-[900px]:col-span-2">
        <h3 className="text-lg leading-6 font-semibold">
          <a href={piece.href} className="underline-offset-4 hover:underline">
            {piece.title}
          </a>
        </h3>
        <p className="text-[15px] leading-[21px] text-cybm-muted">
          {formatShortDateYear(closedAt)}
        </p>
      </div>
      {amounts.map(({ label, value, won }, i) => (
        <p
          key={label}
          className={cn(
            "text-[15px] leading-[21px] text-cybm-muted",
            i === 0 && "max-[900px]:col-start-2",
          )}
        >
          {label}
          <span
            className={cn(
              "block text-lg leading-6 text-cybm-ink",
              won && "font-bold",
            )}
          >
            {formatPrice(value)}
          </span>
        </p>
      ))}
      <div className="max-[900px]:col-span-2 max-[900px]:col-start-2">
        {children}
      </div>
    </li>
  );
}
