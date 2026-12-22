import type { Palette } from "@/components/live/card-style";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

import "./drop-card.css";

type DropStatus = "upcoming" | "live" | "closed";

interface DropCardProps {
  href: string;
  title: string;
  subtitle: string;
  /** Foto recortada, o el icono de la categoría mientras no hay foto. */
  media: { src: string; alt: string; kind?: "photo" | "icon" };
  palette: Palette;
  status: DropStatus;
  /** "Abre el jueves, 8:00 p.m.", "Cierra en 42:10", "Terminó ayer". */
  when: string;
  /** Se lee en el navegador, nunca en el build. Sin él se reserva el espacio. */
  amount?: number;
}

const STATUS: Record<
  DropStatus,
  { label: string; amountLabel: string; dot: string }
> = {
  upcoming: {
    label: "Próxima",
    amountLabel: "Sale en",
    dot: "border-[1.5px] border-cybm-ink",
  },
  live: { label: "En vivo", amountLabel: "Puja actual", dot: "bg-cybm-ink" },
  closed: { label: "Cerrada", amountLabel: "Precio final", dot: "bg-cybm-idle" },
};

/** Un drop en el catálogo. Todo el card es el enlace. */
export function DropCard({
  href,
  title,
  subtitle,
  media,
  palette,
  status,
  when,
  amount,
}: DropCardProps) {
  const { label, amountLabel, dot } = STATUS[status];
  return (
    <a
      href={href}
      data-paleta={palette}
      data-status={status}
      className="drop-card group/drop flex min-w-0 flex-col gap-3.5 rounded-cybm-card outline-none"
    >
      <span className="drop-card-media flex aspect-square items-center justify-center overflow-hidden rounded-cybm-card bg-cybm-mist">
        <img
          src={media.src}
          alt={media.alt}
          className={
            media.kind === "icon"
              ? "size-24"
              : "h-[84%] w-auto max-w-[88%] object-contain"
          }
        />
      </span>
      <span className="flex flex-col gap-1">
        <span className="flex flex-wrap items-center justify-between gap-x-3 text-[15px] leading-[21px]">
          <span className="flex items-center gap-2 font-semibold">
            <span
              aria-hidden="true"
              className={cn("size-[9px] rounded-full", dot)}
            />
            {label}
          </span>
          <span className="text-cybm-muted">{when}</span>
        </span>
        <span className="mt-1 text-lg leading-[23px] font-semibold underline-offset-4 group-hover/drop:underline">
          {title}
        </span>
        <span className="text-[15px] leading-[21px] text-cybm-muted">
          {subtitle}
        </span>
        <span className="mt-1.5 flex h-7 items-baseline gap-2">
          <span className="text-[15px] text-cybm-muted">{amountLabel}</span>
          {amount === undefined ? (
            <span className="h-5 w-20 self-center rounded-xs bg-cybm-mist">
              <span className="sr-only">Cargando precio</span>
            </span>
          ) : (
            <span className="text-[22px] leading-7 font-bold tracking-[-0.02em]">
              {formatPrice(amount)}
            </span>
          )}
        </span>
      </span>
    </a>
  );
}
