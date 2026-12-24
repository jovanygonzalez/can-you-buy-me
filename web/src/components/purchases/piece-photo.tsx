import { Package } from "lucide-react";

import type { Palette } from "@/components/live/card-style";
import type { Purchase } from "@/lib/purchases";
import { cn } from "@/lib/utils";

/** Foto de la pieza comprada; un ícono si su página no está publicada. */
export function PiecePhoto({
  piece,
  className,
}: {
  piece: Purchase["piece"];
  className: string;
}) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-2xl bg-cybm-mist",
        className,
      )}
    >
      {piece ? (
        <img
          src={piece.photo.src}
          alt={piece.photo.alt}
          className="max-h-full max-w-full object-contain"
        />
      ) : (
        <Package
          aria-hidden="true"
          className="size-10 text-cybm-muted"
          strokeWidth={1.4}
        />
      )}
    </div>
  );
}

/** Colores de la pieza; sin página publicada, los de la marca. */
export const purchasePalette = ({ piece }: Purchase): Palette =>
  piece?.palette ?? "mascara";

/** Nombre de la pieza o, si no se conoce, su lote. */
export const purchaseTitle = ({ piece, lot }: Purchase) =>
  piece?.title ?? `Lote ${lot}`;
