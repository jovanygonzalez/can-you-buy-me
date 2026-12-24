import { Lock } from "lucide-react";

import { PieceImage } from "@/components/profile/piece-image";
import { lotLabel, type PieceMap } from "@/components/profile/piece-info";
import { formatPrice, formatShortDateYear } from "@/lib/format";
import type { Win } from "@/lib/profile";
import { cn } from "@/lib/utils";

import "./shelf.css";

const PER_ROW = 4;

const BOARD = "border-b-4 border-cybm-ink bg-cybm-mist";

interface ShelfProps {
  wins: Win[];
  pieces: PieceMap;
  /** Piezas en las que te ganó a ti. */
  wonAgainstYou: Set<number>;
}

/** Las piezas ganadas, paradas sobre una repisa. */
export function Shelf({ wins, pieces, wonAgainstYou }: ShelfProps) {
  const gaps = (PER_ROW - (wins.length % PER_ROW)) % PER_ROW;
  return (
    <ul className="shelf">
      {wins.map(({ pieceId, amount, closedAt, margin }) => {
        const piece = pieces[pieceId];
        const date = formatShortDateYear(closedAt);
        const againstYou = wonAgainstYou.has(pieceId);
        return (
          <li key={pieceId}>
            <a
              href={piece?.href}
              className="group/win flex flex-col gap-3.5 rounded-cybm outline-offset-4 focus-visible:outline-3 focus-visible:outline-cybm-ink"
            >
              <span
                className={cn(
                  "shelf-photo flex h-80 items-end justify-center px-4 max-[900px]:h-[220px]",
                  BOARD,
                )}
              >
                <PieceImage piece={piece} className="max-h-[82%] max-w-full" />
              </span>
              <span className="flex flex-col gap-1 pr-4 text-[15px] leading-[21px]">
                <span className="text-cybm-muted">
                  {piece ? `${lotLabel(pieceId)}, ${date}` : date}
                </span>
                <span
                  className={cn(
                    "text-lg leading-[23px] font-semibold text-balance underline-offset-4",
                    piece && "group-hover/win:underline",
                  )}
                >
                  {piece?.title ?? lotLabel(pieceId)}
                </span>
                <span className="text-[22px] leading-7 font-bold tracking-[-0.02em]">
                  {formatPrice(amount)}
                </span>
                {margin !== undefined && (
                  <span
                    className={
                      againstYou
                        ? "font-semibold text-cybm-danger"
                        : "text-cybm-muted"
                    }
                  >
                    {againstYou ? "Te ganó" : "Ganó"} por {formatPrice(margin)}
                  </span>
                )}
              </span>
            </a>
          </li>
        );
      })}
      {Array.from({ length: gaps }, (_, i) => (
        <li key={`gap-${i}`} aria-hidden="true" className="shelf-gap">
          <div
            className={cn("shelf-photo h-80 max-[900px]:h-[220px]", BOARD)}
          />
        </li>
      ))}
    </ul>
  );
}

/** La repisa de quien todavía no gana. Habla de lo que hace, no de lo que falta. */
export function EmptyShelf({ children }: { children: string }) {
  return (
    <div
      className={cn(
        "flex min-h-80 flex-1 flex-col items-center justify-center gap-2 rounded-t-cybm-media p-6 text-center max-[900px]:min-h-[200px]",
        BOARD,
      )}
    >
      <h2 className="text-[29px] leading-[1.15] font-[650] tracking-[-0.02em] text-balance">
        Su colección empieza aquí
      </h2>
      <p className="max-w-[420px] leading-[25px] text-balance text-cybm-muted">
        {children}
      </p>
    </div>
  );
}

/** La repisa de un perfil privado, tapada con una cortina. */
export function PrivateShelf({ name }: { name: string }) {
  return (
    <div
      className={cn(
        "relative flex min-h-80 flex-1 items-center justify-center overflow-hidden rounded-t-cybm-media px-6 pt-12 pb-16 max-[900px]:min-h-[340px]",
        BOARD,
      )}
    >
      <div aria-hidden="true" className="shelf-curtain absolute inset-0">
        <div className="absolute inset-x-0 top-0 bottom-[26px]" />
        <svg className="absolute bottom-[13px] left-0 h-3.5 w-full">
          <defs>
            <pattern
              id="curtain-hem"
              width="56"
              height="14"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M0 0H56Q50 5 42 9Q28 16 14 9Q6 5 0 0Z"
                fill="currentColor"
              />
            </pattern>
          </defs>
          <rect width="100%" height="14" fill="url(#curtain-hem)" />
        </svg>
      </div>
      <div className="relative flex w-full max-w-[420px] flex-col items-center gap-2 rounded-cybm-card border border-cybm-border bg-cybm-surface px-6 py-7 text-center">
        <Lock aria-hidden="true" className="size-7" strokeWidth={1.6} />
        <h2 className="text-[29px] leading-[1.15] font-[650] tracking-[-0.02em] text-balance">
          Colección privada
        </h2>
        <p className="leading-[25px] text-balance wrap-anywhere text-cybm-muted">
          {name} guarda sus piezas para sí. Sus pujas siguen a la vista en cada
          subasta.
        </p>
      </div>
    </div>
  );
}
