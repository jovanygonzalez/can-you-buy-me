/** Columnas de las hojas de giro de la landing. */
const COLUMNS = 5;

/** `transform` que deja a la vista un cuadro de la hoja. */
export function frameTransform(frame: number, rows: number): string {
  const x = (frame % COLUMNS) * (100 / COLUMNS);
  const y = Math.floor(frame / COLUMNS) * (100 / rows);
  return `translate(${-x}%, ${-y}%)`;
}

/**
 * `sizes` de las hojas. En teléfono se declara menos de lo que miden para que
 * una pantalla 3x use la hoja chica: la grande pesa el doble con datos móviles.
 */
export const SPRITE_SIZES = "(max-width: 640px) 530px, 2400px";
