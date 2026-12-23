import type { Country } from "@/lib/market";

/**
 * La subasta que cada país tiene ahora o la siguiente; una a la vez. Se cambia
 * a mano al publicar una pieza nueva, porque su texto y fotos van en el HTML.
 */
export const currentAuctionIds: Record<Country, number> = { MX: 7, BR: 8 };
