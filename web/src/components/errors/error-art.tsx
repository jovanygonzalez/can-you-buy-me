import { Clock, WifiOff } from "lucide-react";
import type { ReactNode } from "react";

export type ErrorKind =
  "notFound" | "accountRemoved" | "sessionExpired" | "offline" | "serverError";

const PALETTE: Record<ErrorKind, string> = {
  notFound: "pintura",
  accountRemoved: "tenis",
  sessionExpired: "tenis",
  offline: "mascara",
  serverError: "moto",
};

/** Las cuatro paletas chicas del fondo; son iguales en todas las pantallas. */
const BACK = [
  { at: "translate(88 366) rotate(-10)", fill: "fill-(--pieza-2)" },
  { at: "translate(176 434) rotate(4)", fill: "fill-(--pieza-3)" },
  { at: "translate(396 432) rotate(-4)", fill: "fill-(--pieza-4)" },
  { at: "translate(478 362) rotate(9)", fill: "fill-(--pieza-2)" },
];

function Disc() {
  return (
    <>
      <circle r="112" className="fill-(--pieza-1)" />
      <circle r="97" fill="none" strokeWidth="2" className="stroke-white/28" />
    </>
  );
}

/** La paleta del centro con el palo entero; `tilt` la inclina, no su dibujo. */
function Paddle({
  y = 190,
  tilt,
  children,
}: {
  y?: number;
  tilt: number;
  children: ReactNode;
}) {
  return (
    <g transform={`translate(280 ${y}) rotate(${tilt})`}>
      <rect
        x="-20"
        y="96"
        width="40"
        height="420"
        className="fill-(--pieza-1)"
      />
      <Disc />
      <g transform={`rotate(${-tilt})`}>{children}</g>
    </g>
  );
}

const CODE = {
  textAnchor: "middle",
  fontSize: 86,
  fontWeight: 700,
  letterSpacing: -2.6,
  className: "fill-white",
} as const;

const ICON = { color: "white", strokeWidth: 1.7 } as const;

const FRONT: Record<ErrorKind, ReactNode> = {
  notFound: (
    <Paddle tilt={-6}>
      <text x="0" y="30" {...CODE}>
        404
      </text>
    </Paddle>
  ),
  // El palo roto.
  serverError: (
    <>
      <path
        d="M260 500V398L272 410L284 392L300 404V500Z"
        className="fill-(--pieza-1)"
      />
      <g transform="translate(318 196) rotate(17)">
        <path
          d="M-20 96H20V150L8 162L-4 146L-20 158Z"
          className="fill-(--pieza-1)"
        />
        <Disc />
        <text x="0" y="30" {...CODE}>
          500
        </text>
      </g>
    </>
  ),
  offline: (
    <Paddle tilt={-4}>
      <WifiOff x={-57.6} y={-57.6} size={115.2} {...ICON} />
    </Paddle>
  ),
  sessionExpired: (
    <Paddle y={232} tilt={5}>
      <Clock x={-55.2} y={-55.2} size={110.4} {...ICON} />
    </Paddle>
  ),
  // Solo queda la silueta.
  accountRemoved: (
    <path
      transform="translate(280 190)"
      d="M20 400V110.2A112 112 0 1 0 -20 110.2V400"
      strokeWidth="4"
      strokeDasharray="13 11"
      strokeLinecap="round"
      className="fill-white stroke-(--pieza-1)"
    />
  ),
};

/** Ilustración decorativa: paletas de subasta con el motivo del error. */
export function ErrorArt({ kind }: { kind: ErrorKind }) {
  return (
    <svg
      viewBox="0 0 560 480"
      aria-hidden="true"
      data-paleta={PALETTE[kind]}
      className="block h-auto w-full"
    >
      <circle cx="280" cy="214" r="186" className="fill-(--pieza-3)/42" />
      {BACK.map(({ at, fill }) => (
        <g key={at} transform={at} className={fill}>
          <rect x="-11" y="48" width="22" height="200" />
          <circle r="58" />
        </g>
      ))}
      {FRONT[kind]}
    </svg>
  );
}
