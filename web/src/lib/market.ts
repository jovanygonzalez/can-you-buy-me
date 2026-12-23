/**
 * País de una subasta. Define juntos la moneda, el formato y el idioma: no hay
 * selector aparte para ninguno. Es el único lugar donde se escriben.
 */
export const markets = {
  MX: { lang: "es-MX", currency: "MXN", symbol: "$", hour12: true },
  // Todavía sin páginas. El espacio es duro para que el precio no se parta.
  BR: { lang: "pt-BR", currency: "BRL", symbol: "R$\u00a0", hour12: false },
} as const;

export type Country = keyof typeof markets;
export type Market = (typeof markets)[Country];

/** El país de las páginas sin prefijo: /, /drops, /drops/7. */
export const defaultCountry = "MX" satisfies Country;
export const defaultMarket: Market = markets[defaultCountry];
