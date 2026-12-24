import { getImage } from "astro:assets";

import type { DropCardData } from "@/components/drop-card";
import { lotNumber, type ClosedLot } from "@/lib/closed-lots";
import { formatShortDateYear, marketTime } from "@/lib/format";

const CARD_PHOTO_WIDTH = 640;

/** Prepara un lote para el catálogo, con la foto reducida. Solo en el build. */
export async function toDropCard(lot: ClosedLot): Promise<DropCardData> {
  const { piece } = lot;
  const { cover } = piece;
  const image = await getImage({
    src: cover.src,
    width: Math.min(CARD_PHOTO_WIDTH, cover.src.width),
    quality: 85,
  });
  return {
    href: `/drops/${piece.id}`,
    lot: lotNumber(lot),
    title: piece.title,
    description: piece.summary,
    photo: { src: image.src, alt: cover.alt },
    palette: piece.card.palette,
    closedOn: formatShortDateYear(marketTime(lot.closedAt)),
    finalPrice: lot.finalPrice,
  };
}
