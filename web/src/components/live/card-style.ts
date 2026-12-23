/** Estilos del card de puja. El subastador elige uno por drop. */
export const CARD_STYLES = [
  "filo",
  "textura",
  "simple",
  "aura",
  "asomada",
  "vitrina",
] as const;

/** Los que se ven bien sin imágenes extra de la pieza (CardArt). */
export const PLAIN_STYLES = [
  "filo",
  "simple",
  "aura",
] as const satisfies readonly CardStyle[];

export type CardStyle = (typeof CARD_STYLES)[number];

/** Paletas de producto definidas en global.css ([data-paleta]). */
export type Palette =
  | "mascara"
  | "moto"
  | "tenis"
  | "pintura"
  | "barro"
  | "talavera"
  | "volcan"
  | "tapete"
  | "luchador"
  | "casco";

/** Imágenes de la pieza que usan algunos estilos. Son URLs ya resueltas. */
export interface CardArt {
  /** Textura: acercamiento que recorre la franja superior. */
  texture: string;
  /** Asomada: la pieza sobre el card; cambia de ángulo según cómo vas. */
  peek: { neutral: string; winning: string; outbid: string };
  /** Vitrina: hoja de 10 columnas con la pieza en giro. */
  sprite: string;
}
