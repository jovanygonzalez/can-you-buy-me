import { Package } from "lucide-react";
import type { CSSProperties } from "react";

import type { PieceInfo } from "@/components/profile/piece-info";
import { cn } from "@/lib/utils";

interface PieceImageProps {
  piece: PieceInfo | undefined;
  /** El nombre ya está escrito junto a la foto. */
  decorative?: boolean;
  className?: string;
  style?: CSSProperties;
}

/** Foto de la pieza; un ícono si su página no está publicada. */
export function PieceImage({
  piece,
  decorative = false,
  className,
  style,
}: PieceImageProps) {
  if (!piece) {
    return (
      <Package
        aria-hidden="true"
        className="m-auto size-10 shrink-0 text-cybm-muted"
        strokeWidth={1.4}
      />
    );
  }
  return (
    <img
      src={piece.photo.src}
      alt={decorative ? "" : piece.photo.alt}
      className={cn("object-contain", className)}
      style={style}
    />
  );
}
