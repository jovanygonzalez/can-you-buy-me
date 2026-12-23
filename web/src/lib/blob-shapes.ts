/**
 * Formas orgánicas de la landing: cada categoría tiene la suya. Un contorno es
 * una lista de radios alrededor del centro, así que pasar de una forma a otra
 * es interpolar números.
 */

const POINTS = 144;
const TURN = Math.PI * 2;

const SHAPES = {
  coleccionables: (a: number) => 425 + 62 * Math.cos(3 * a + 0.5),
  escultura: (a: number) =>
    430 + 62 * Math.sin(5 * a + 0.6) + 46 * Math.sin(3 * a + 2),
  pinturas: (a: number) =>
    450 + 58 * Math.cos(2 * a + 0.5) + 48 * Math.sin(3 * a + 1),
  artesanias: (a: number) => 440 + 44 * Math.cos(12 * a),
  // Arco con el piso plano.
  diseno: (a: number) => {
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    if (sin <= 0) return 470;
    return Math.min(
      470 / Math.max(Math.abs(cos), 0.001),
      330 / Math.max(sin, 0.001),
      545,
    );
  },
};

/** Clave de categoría; también es el valor de `data-campo` en global.css. */
export type Campo = keyof typeof SHAPES;

/** Radios del contorno, con escala y giro opcionales. */
export function shapeRadii(shape: Campo, scale = 1, rotation = 0): number[] {
  return Array.from(
    { length: POINTS },
    (_, i) => SHAPES[shape]((i / POINTS) * TURN + rotation) * scale,
  );
}

/** Ondulación lenta del contorno en el instante `time`. */
export function waveRadii(
  radii: number[],
  scale: number,
  time: number,
  phase: number,
): number[] {
  return radii.map(
    (radius, i) =>
      radius * scale +
      9 * Math.sin((i / POINTS) * TURN * 2 + time * 0.7 + phase),
  );
}

/** Atributo `d` de un contorno suave centrado en (dx, dy). */
export function shapePath(radii: number[], dx = 0, dy = 0): string {
  const points = radii.map((radius, i) => {
    const angle = (i / POINTS) * TURN;
    return [dx + radius * Math.cos(angle), dy + radius * Math.sin(angle)];
  });
  const middle = (a: number[], b: number[]) =>
    `${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(1)}`;

  let path = `M${middle(points[POINTS - 1], points[0])}`;
  points.forEach((point, i) => {
    const next = points[(i + 1) % POINTS];
    path += `Q${point[0].toFixed(1)} ${point[1].toFixed(1)} ${middle(point, next)}`;
  });
  return `${path}Z`;
}
