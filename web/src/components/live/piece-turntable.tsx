import { Rotate3d } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { Country } from "@/lib/market";
import { messages } from "@/lib/messages";

const SCROLL_PX_PER_FRAME = 75;

interface PieceTurntableProps {
  country: Country;
  /** URLs de los cuadros, de un perfil al otro. */
  frames: string[];
  start: number;
  alt: string;
}

/**
 * La pieza en giro. Avanza con el scroll hasta que la persona usa el control;
 * desde ahí manda el control.
 */
export default function PieceTurntable({
  country,
  frames,
  start,
  alt,
}: PieceTurntableProps) {
  const [index, setIndex] = useState(start);
  const manual = useRef(false);
  const last = frames.length - 1;

  // Precarga para que el giro no parpadee.
  useEffect(() => {
    for (const src of frames) new Image().src = src;
  }, [frames]);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onScroll = () => {
      if (manual.current || reduced.matches) return;
      const steps = Math.floor(window.scrollY / SCROLL_PX_PER_FRAME);
      setIndex(Math.min(last, start + steps));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [last, start]);

  return (
    <div className="relative flex h-[600px] items-center justify-center overflow-hidden rounded-cybm-media bg-cybm-mist">
      <img
        src={frames[index]}
        alt={alt}
        className="mb-11 h-[490px] w-auto max-w-[94%] object-contain"
      />
      <label className="absolute bottom-3.5 left-1/2 flex h-11 -translate-x-1/2 items-center gap-3 rounded-full border border-cybm-border bg-cybm-surface px-[18px] text-[15px] font-semibold whitespace-nowrap">
        <Rotate3d
          aria-hidden="true"
          className="size-[22px] shrink-0"
          strokeWidth={1.6}
        />
        {messages[country].piece.turn}
        <input
          type="range"
          min={0}
          max={last}
          step={1}
          value={index}
          onChange={(event) => {
            manual.current = true;
            setIndex(Number(event.target.value));
          }}
          className="h-11 w-[180px] cursor-pointer accent-cybm-ink"
        />
      </label>
    </div>
  );
}
