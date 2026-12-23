/** Ancho y márgenes laterales de las secciones de /como-funciona. */
export const CONTAINER = "mx-auto max-w-[1240px] px-8 max-[740px]:px-5";

/** Título de sección. */
export const HEADING =
  "text-[clamp(34px,2.2vw_+_24px,52px)] leading-[1.06] font-[650] tracking-[-0.03em] text-balance";

/** Dos columnas: se juntan en tablet y se apilan en teléfono. */
export const ROW =
  "flex flex-wrap items-center max-[1100px]:flex-nowrap max-[1100px]:gap-10 max-[740px]:flex-col max-[740px]:items-stretch";

/** Columna de ROW; la base se define en cada sección. */
export const COLUMN =
  "min-w-0 max-[1100px]:flex-[1_1_0] max-[740px]:flex-none";
