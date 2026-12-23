import { getImage } from "astro:assets";

import type { DropCardData } from "@/components/drop-card";
import { formatShortDateYear } from "@/lib/format";
import { lotNumber, type ClosedLot } from "@/lib/mock/lots";

const CARD_PHOTO_WIDTH = 640;

/** Prepara un lote para el catálogo, con la foto reducida. Solo en el build. */
export async function toDropCard(lot: ClosedLot): Promise<DropCardData> {
  const { auction, photo } = lot;
  const image = await getImage({
    src: photo.src,
    width: Math.min(CARD_PHOTO_WIDTH, photo.src.width),
    quality: 85,
  });
  return {
    href: `/drops/${auction.id}`,
    lot: lotNumber(lot),
    title: auction.title,
    description: auction.description,
    photo: { src: image.src, alt: photo.alt },
    palette: lot.palette,
    closedOn: formatShortDateYear(lot.closedAt),
    finalPrice: lot.finalPrice,
  };
}
