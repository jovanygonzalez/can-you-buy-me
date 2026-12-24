import { getImage } from "astro:assets";

import { marketPath } from "@/lib/market";
import { getPieces } from "@/lib/pieces";
import type { PurchasePieces } from "@/lib/purchases";

const PHOTO_WIDTH = 640;

/**
 * Texto y foto de cada pieza para Mi cuenta y Mis compras. Es información
 * pública; quién ganó cuál se pregunta en el navegador. Solo en el build.
 */
export async function getPurchasePieces(): Promise<PurchasePieces> {
  const entries = (await getPieces()).map(
    async ({ id, title, country, cover, card }) => {
      const image = await getImage({
        src: cover.src,
        width: Math.min(PHOTO_WIDTH, cover.src.width),
        quality: 85,
      });
      return [
        id,
        {
          title,
          href: marketPath(country, `/drops/${id}`),
          photo: { src: image.src, alt: cover.alt },
          palette: card.palette,
        },
      ] as const;
    },
  );
  return Object.fromEntries(await Promise.all(entries));
}
