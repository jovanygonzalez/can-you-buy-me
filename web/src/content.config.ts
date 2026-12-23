import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { defineCollection, type SchemaContext } from "astro:content";

import { FACT_ICONS } from "@/components/fact-icons";
import {
  CARD_STYLES,
  PALETTES,
  PLAIN_STYLES,
  type CardStyle,
} from "@/components/live/card-style";
import { countries } from "@/lib/market";

/**
 * Formato de una pieza: su texto y sus fotos, nunca precio ni estado (eso vive
 * en Postgres). Los objetos son estrictos para que un campo mal escrito detenga
 * la construcción. Guía: src/content/pieces/README.md.
 */
function pieceSchema({ image }: SchemaContext) {
  const text = z.string().trim().min(1);
  const photo = z.strictObject({ src: image(), alt: text });
  const country = z.enum(countries);
  const plainStyles: readonly CardStyle[] = PLAIN_STYLES;

  return z.strictObject({
    /** Dónde se subasta: define el idioma de los textos y la moneda. */
    country,
    title: text,
    /** Nombre en el idioma de otros países, para el selector. */
    names: z.partialRecord(country, text).default({}),
    subtitle: text.optional(),
    /** Una línea para el catálogo. */
    summary: text,
    /** Para buscadores y enlaces compartidos; sin ella se usa `summary`. */
    description: text.optional(),
    category: text,
    /** Palabras extra con las que se encuentra en el buscador. */
    keywords: z.string().default(""),
    /** Foto recortada para el catálogo. */
    cover: photo,
    /** Sin giro se muestra `cover`. */
    turntable: z
      .strictObject({
        alt: text,
        start: z.int().min(0),
        frames: z.array(image()).min(2),
      })
      .refine(({ start, frames }) => start < frames.length, {
        path: ["start"],
        error: "`start` no corresponde a ningún cuadro de `frames`",
      })
      .optional(),
    card: z
      .strictObject({
        style: z.enum(CARD_STYLES).default("filo"),
        palette: z.enum(PALETTES),
        /** Imágenes que piden los estilos Textura, Vitrina y Asomada. */
        art: z
          .strictObject({
            texture: image(),
            sprite: image(),
            peek: z.strictObject({
              neutral: image(),
              winning: image(),
              outbid: image(),
            }),
          })
          .optional(),
      })
      .refine(({ style, art }) => art || plainStyles.includes(style), {
        path: ["art"],
        error: `Sin \`art\` solo se puede usar: ${PLAIN_STYLES.join(", ")}`,
      }),
    // Las secciones que falten no se muestran.
    facts: z
      .array(
        z.strictObject({ icon: z.enum(FACT_ICONS), title: text, detail: text }),
      )
      .min(1)
      .optional(),
    story: z.strictObject({ title: text, body: text, photo }).optional(),
    closeUps: z
      .strictObject({
        /** "Mírala de cerca" o "Míralo de cerca", según la pieza. */
        title: text,
        items: z
          .array(z.strictObject({ title: text, body: text, photo }))
          .min(1),
      })
      .optional(),
    process: z
      .strictObject({ title: text, paragraphs: z.array(text).min(1), photo })
      .optional(),
    specs: z.array(z.strictObject({ label: text, value: text })).min(1),
    /** Advertencia propia de la pieza; encabeza "Antes de pujar". */
    disclosure: z.strictObject({ title: text, body: text }).optional(),
  });
}

const pieces = defineCollection({
  loader: glob({
    base: "./src/content/pieces",
    pattern: "*/pieza.yaml",
    // La carpeta completa: el número se valida en lib/pieces.ts.
    generateId: ({ entry }) => entry.split("/")[0],
  }),
  schema: pieceSchema,
});

export const collections = { pieces };
