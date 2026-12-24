/**
 * País de una subasta. Define juntos la moneda, el formato, el idioma y la
 * ruta: no hay selector aparte para ninguno. Es el único lugar donde se
 * escriben; los textos de cada país están en messages.ts.
 */
export const markets = {
  MX: {
    name: "México",
    path: "",
    lang: "es-MX",
    currency: "MXN",
    symbol: "$",
    hour12: true,
    timeZone: "America/Mexico_City",
    /** Para pujar hay que tener una dirección en el país. */
    addressToBid: false,
  },
  BR: {
    name: "Brasil",
    path: "/br",
    lang: "pt-BR",
    currency: "BRL",
    // El espacio es duro para que el precio no se parta.
    symbol: "R$\u00a0",
    hour12: false,
    timeZone: "America/Sao_Paulo",
    addressToBid: true,
  },
} as const;

export type Country = keyof typeof markets;
export type Market = (typeof markets)[Country];

export const countries = Object.keys(markets) as Country[];

/** El país de las páginas sin prefijo: /, /drops, /drops/7. */
export const defaultCountry = "MX" satisfies Country;
export const defaultMarket: Market = markets[defaultCountry];

/** Ruta de una página en un país: /drops/7, /br/drops/8. */
export function marketPath(country: Country, path: `/${string}`): string {
  return `${markets[country].path}${path}`;
}
