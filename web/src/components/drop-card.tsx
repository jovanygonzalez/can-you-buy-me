import type { Palette } from "@/components/live/card-style";
import { formatPrice } from "@/lib/format";

import "./piece-border.css";
import "./drop-card.css";

/** Datos de la tarjeta, ya listos para pasar de Astro a una isla. */
export interface DropCardData {
  href: string;
  /** "06" */
  lot: string;
  title: string;
  description: string;
  photo: { src: string; alt: string };
  palette: Palette;
  /** "7 dic 2026" */
  closedOn: string;
  finalPrice: number;
}

/** Cuadrícula de tarjetas: tres columnas, dos en teléfono. */
export const DROP_GRID =
  "grid grid-cols-[repeat(auto-fill,minmax(max(150px,30%),1fr))] gap-x-[clamp(16px,2vw,24px)] gap-y-12";

/** Una pieza ya subastada en el catálogo. Todo el card es el enlace. */
export function DropCard({
  href,
  lot,
  title,
  description,
  photo,
  palette,
  closedOn,
  finalPrice,
}: DropCardData) {
  return (
    <a
      href={href}
      data-paleta={palette}
      className="drop-card group/drop flex min-w-0 flex-col gap-3.5 rounded-cybm-card outline-none"
    >
      <div className="drop-card-media flex aspect-square items-center justify-center overflow-hidden rounded-cybm-card bg-cybm-mist">
        <img
          src={photo.src}
          alt={photo.alt}
          className="size-[84%] object-contain"
        />
      </div>
      <div className="flex flex-col gap-1 text-[15px] leading-[21px]">
        <div className="flex flex-wrap justify-between gap-x-3">
          <span className="font-semibold">Lote {lot}</span>
          <span className="text-cybm-muted">{closedOn}</span>
        </div>
        <h3 className="mt-1 text-lg leading-[23px] font-semibold text-balance underline-offset-4 group-hover/drop:underline">
          {title}
        </h3>
        <p className="text-pretty text-cybm-muted">{description}</p>
        <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
          <span className="text-cybm-muted">Precio final</span>
          <span className="text-[22px] leading-7 font-bold tracking-[-0.02em]">
            {formatPrice(finalPrice)}
          </span>
        </p>
      </div>
    </a>
  );
}
