import { useEffect, useRef, type ReactNode } from "react";

import { useMarket } from "@/components/market-context";
import type {
  CardArt,
  CardStyle,
  Palette,
} from "@/components/live/card-style";
import type { Standing } from "@/lib/live-auction";

import "./bid-card.css";

export type Phase = "upcoming" | "open" | "final" | "closed";

interface BidCardFrameProps {
  estilo: CardStyle;
  palette: Palette;
  /** Sin imágenes solo se usan los PLAIN_STYLES. */
  art?: CardArt;
  phase: Phase;
  standing: Standing;
  pulsing: boolean;
  celebrating: boolean;
  children: ReactNode;
}

/**
 * Marco del card: lo único que cambia entre los seis estilos. El contenido
 * (precio, estado, botones) es el mismo para todos.
 */
export function BidCardFrame({
  estilo,
  palette,
  art,
  phase,
  standing,
  pulsing,
  celebrating,
  children,
}: BidCardFrameProps) {
  const { t } = useMarket();
  return (
    <div
      className="bid-frame"
      data-estilo={estilo}
      data-paleta={palette}
      data-phase={phase}
      data-pulsing={pulsing || undefined}
      data-celebrating={celebrating || undefined}
    >
      {estilo === "aura" && (
        <div className="bid-aura" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      )}
      {estilo === "asomada" && art && (
        <img className="bid-asomada" src={art.peek[standing]} alt="" />
      )}

      <aside className="bid-card" aria-label={t.bid.card}>
        {estilo === "textura" && art && (
          <div className="bid-textura" aria-hidden="true">
            <img src={art.texture} alt="" />
            <span />
          </div>
        )}
        {estilo === "vitrina" && art && (
          <>
            <div className="bid-vitrina-luz" aria-hidden="true" />
            <SpinningPiece sprite={art.sprite} fast={pulsing} />
          </>
        )}
        {children}
      </aside>
    </div>
  );
}

const SPRITE_COLUMNS = 10;
const SPRITE_CELL = { width: 120, height: 141 };
/** Cuadro central y amplitud del vaivén: recorre los cuadros 2 a 94. */
const SPRITE_CENTER = 48;
const SPRITE_SWING = 46;

function spritePosition(frame: number): string {
  const x = (frame % SPRITE_COLUMNS) * SPRITE_CELL.width;
  const y = Math.floor(frame / SPRITE_COLUMNS) * SPRITE_CELL.height;
  return `${-x}px ${-y}px`;
}

/** La pieza oscila y acelera cuando entra una puja. */
function SpinningPiece({ sprite, fast }: { sprite: string; fast: boolean }) {
  const { t } = useMarket();
  const ref = useRef<HTMLDivElement>(null);
  const fastRef = useRef(fast);

  useEffect(() => {
    fastRef.current = fast;
  }, [fast]);

  // Fuera del estado de React: cambia en cada cuadro de animación.
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let phase = -0.34;
    let speed = 1;
    let last = performance.now();
    let raf = requestAnimationFrame(function turn(now) {
      const elapsed = Math.min(60, Math.max(0, now - last));
      last = now;
      speed += ((fastRef.current ? 7 : 1) - speed) * 0.06;
      if (!reduced.matches) phase += elapsed * 0.00042 * speed;
      const frame = Math.round(SPRITE_CENTER + SPRITE_SWING * Math.sin(phase));
      if (ref.current) {
        ref.current.style.backgroundPosition = spritePosition(frame);
      }
      raf = requestAnimationFrame(turn);
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div
      ref={ref}
      className="bid-vitrina-pieza"
      role="img"
      aria-label={t.bid.spinning}
      style={{ backgroundImage: `url(${sprite})` }}
    />
  );
}
