import { useEffect, useRef, useState, type PointerEvent } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  shapePath,
  shapeRadii,
  waveRadii,
  type Campo,
} from "@/lib/blob-shapes";
import type { HeroPiece } from "@/lib/landing-pieces";
import { useCurrentAuction } from "@/lib/mock/current-auction";
import { SPRITE_SIZES, frameTransform } from "@/lib/sprite";
import { cn } from "@/lib/utils";

import "./landing.css";

const SECONDS_PER_PIECE = 7;
/** Espera antes de bajar la siguiente pieza, para no competir con la primera. */
const PRELOAD_DELAY_MS = 2500;
const RING_SCALE = 1.13;

interface HeroStageProps {
  pieces: HeroPiece[];
  /** Pieza con la que abre: la que está en subasta. */
  initial: Campo;
  auctionHref: string;
  /** Elemento cuyo `data-campo` sigue a la pieza elegida. */
  rootId: string;
}

const mainRadii = (piece: HeroPiece) => shapeRadii(piece.campo);
const secondRadii = ({ campo, second }: HeroPiece) =>
  shapeRadii(campo, second.scale, second.rotation);

/** Inicio de la landing: titular y las piezas girando sobre formas de color. */
export default function HeroStage({
  pieces,
  initial,
  auctionHref,
  rootId,
}: HeroStageProps) {
  const start = pieces.findIndex(({ campo }) => campo === initial);
  const [index, setIndex] = useState(start);
  const [paused, setPaused] = useState(false);
  const [loaded, setLoaded] = useState(() => new Set([start]));
  const piece = pieces[index];

  const stage = useRef<HTMLDivElement>(null);
  const ring = useRef<SVGPathElement>(null);
  const second = useRef<SVGPathElement>(null);
  const main = useRef<SVGPathElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const images = useRef<(HTMLImageElement | null)[]>([]);
  const drag = useRef<{ x: number; from: number } | null>(null);
  // Lo que cambia en cada cuadro vive fuera de React.
  const motion = useRef({
    index: start,
    paused: false,
    /** Giro elegido a mano, de 0 a 1; `null` si gira sola. */
    manual: null as number | null,
    turn: 0.5,
    waited: 0,
  });

  const select = (next: number) => {
    motion.current.manual = null;
    motion.current.waited = 0;
    setIndex(next);
  };

  const turnTo = (value: number) => {
    motion.current.manual = Math.min(1, Math.max(0, value));
    motion.current.waited = 0;
  };

  const togglePause = () => {
    // Al seguir, el giro deja de obedecer al control.
    if (paused) motion.current.manual = null;
    motion.current.paused = !paused;
    setPaused(!paused);
  };

  useEffect(() => {
    motion.current.index = index;
    document.getElementById(rootId)?.setAttribute("data-campo", piece.campo);

    const load = (item: number) =>
      setLoaded((current) =>
        current.has(item) ? current : new Set(current).add(item),
      );
    load(index);
    const preload = window.setTimeout(
      () => load((index + 1) % pieces.length),
      PRELOAD_DELAY_MS,
    );

    // En teléfono los botones se desplazan: deja a la vista el elegido.
    const row = picker.current;
    const button = row?.children[index] as HTMLElement | undefined;
    if (row && button && row.scrollWidth > row.clientWidth) {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
      row.scrollTo({
        left: button.offsetLeft - 20,
        behavior: reduced.matches ? "auto" : "smooth",
      });
    }
    return () => window.clearTimeout(preload);
  }, [index, piece.campo, pieces.length, rootId]);

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const targets = pieces.map((item) => ({
      main: mainRadii(item),
      second: secondRadii(item),
    }));
    const shape = {
      main: mainRadii(pieces[start]),
      second: secondRadii(pieces[start]),
      x: pieces[start].second.x,
      y: pieces[start].second.y,
    };
    let time = 0;
    let previous = 0;
    let request = 0;

    const draw = (now: number) => {
      const elapsed = Math.min(0.05, (now - previous) / 1000);
      previous = now;
      const state = motion.current;
      const current = pieces[state.index];
      const moving = !reduced.matches && !state.paused;

      if (moving) {
        time += elapsed;
        if (state.manual === null) {
          state.waited += elapsed;
          if (state.waited > SECONDS_PER_PIECE) {
            state.waited = 0;
            setIndex((state.index + 1) % pieces.length);
          }
        }
      }

      const ease = reduced.matches ? 1 : 1 - Math.exp(-elapsed * 5.5);
      const target = targets[state.index];
      const approach = (from: number, to: number) => from + (to - from) * ease;
      shape.main = shape.main.map((r, i) => approach(r, target.main[i]));
      shape.second = shape.second.map((r, i) => approach(r, target.second[i]));
      shape.x = approach(shape.x, current.second.x);
      shape.y = approach(shape.y, current.second.y);

      main.current?.setAttribute(
        "d",
        shapePath(waveRadii(shape.main, 1, time, 0)),
      );
      ring.current?.setAttribute(
        "d",
        shapePath(waveRadii(shape.main, RING_SCALE, time, 2)),
      );
      second.current?.setAttribute(
        "d",
        shapePath(waveRadii(shape.second, 1, time, 4), shape.x, shape.y),
      );

      const auto = reduced.matches ? 0.5 : 0.5 + 0.46 * Math.sin(time * 0.62);
      state.turn = state.manual ?? auto;
      const image = images.current[state.index];
      if (image) {
        image.style.transform = frameTransform(
          Math.round(state.turn * (current.frames - 1)),
          current.rows,
        );
      }
      if (slider.current) slider.current.value = String(state.turn * 100);

      request = requestAnimationFrame(draw);
    };

    // Fuera de pantalla no se dibuja nada.
    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(request);
      if (!entry.isIntersecting) return;
      previous = performance.now();
      request = requestAnimationFrame(draw);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(request);
    };
  }, [pieces, start]);

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    drag.current = { x: event.clientX, from: motion.current.turn };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const moveDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const distance = event.clientX - drag.current.x;
    turnTo(
      drag.current.from + distance / (event.currentTarget.clientWidth * 0.8),
    );
  };
  const endDrag = () => {
    drag.current = null;
  };

  const opening = pieces[start];
  return (
    <section
      aria-label="Piezas en pantalla"
      className="relative mx-auto flex max-w-[1304px] flex-wrap items-center gap-x-10 gap-y-6 px-8 pt-6 max-[640px]:px-5"
    >
      {/* En teléfono el texto se reparte alrededor de la pieza. */}
      <div className="relative z-3 flex min-w-0 flex-[1_1_440px] flex-col gap-7 max-[1100px]:basis-[300px] max-[640px]:contents">
        <h1 className="text-[clamp(50px,6.6vw,94px)] leading-[0.95] font-[650] tracking-[-0.045em] max-[640px]:order-1 max-[640px]:basis-full">
          ¿Puedes comprarme?
        </h1>
        <p className="max-w-[440px] text-[26px] leading-[1.35] tracking-[-0.01em] text-balance max-[640px]:order-1 max-[640px]:max-w-none max-[640px]:basis-full">
          Ver es gratis.{" "}
          <span className="whitespace-nowrap">Lo otro, ya veremos.</span>
        </p>
        <div className="flex flex-wrap gap-3 max-[640px]:order-1 max-[640px]:basis-full max-[640px]:flex-nowrap max-[640px]:gap-2">
          <a
            href={auctionHref}
            className={cn(
              buttonVariants({ size: "xl" }),
              "px-7 text-lg max-[640px]:flex-1 max-[640px]:px-1.5 max-[640px]:text-[clamp(14px,4vw,16px)]",
            )}
          >
            <AuctionCta />
          </a>
          <a
            href="#vender"
            className={cn(
              buttonVariants({ size: "xl", variant: "outline" }),
              "px-7 text-lg max-[640px]:flex-1 max-[640px]:px-1.5 max-[640px]:text-[clamp(14px,4vw,16px)]",
            )}
          >
            Vender una pieza
          </a>
        </div>
        <div className="flex min-h-20 flex-col gap-0.5 pt-2 max-[640px]:order-3 max-[640px]:min-h-[76px] max-[640px]:basis-full max-[640px]:pt-0">
          <strong className="text-[22px] leading-7 font-[650] tracking-[-0.02em]">
            {piece.name}
          </strong>
          <span className="max-w-[400px] text-base leading-[23px] text-cybm-muted">
            {piece.note}
          </span>
        </div>
      </div>

      <div className="relative flex min-w-0 flex-[1_1_600px] flex-col items-center max-[1100px]:basis-[380px] max-[640px]:order-2 max-[640px]:mt-3.5 max-[640px]:basis-full">
        <div
          ref={stage}
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className="relative aspect-[1/0.98] w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
        >
          <svg
            aria-hidden="true"
            viewBox="-600 -600 1200 1200"
            className="absolute top-[-14%] left-[-12%] h-auto w-[128%] max-w-none overflow-visible"
          >
            <path
              ref={ring}
              className="landing-tint fill-(--campo-3)"
              d={shapePath(shapeRadii(opening.campo, RING_SCALE))}
            />
            <path
              ref={second}
              className="landing-tint fill-(--campo-4)"
              d={shapePath(
                secondRadii(opening),
                opening.second.x,
                opening.second.y,
              )}
            />
            <path
              ref={main}
              className="landing-tint fill-(--campo-2)"
              d={shapePath(mainRadii(opening))}
            />
          </svg>
          {pieces.map((item, i) => (
            <div
              key={item.campo}
              role="img"
              aria-label={item.name}
              aria-hidden={i !== index}
              data-active={i === index}
              className="landing-piece pointer-events-none absolute top-1/2 left-1/2 overflow-hidden"
              style={{
                width: item.heroWidth,
                aspectRatio: `${item.cell.width} / ${item.cell.height}`,
              }}
            >
              {loaded.has(i) && (
                <img
                  ref={(node) => {
                    images.current[i] = node;
                  }}
                  srcSet={item.image.srcSet}
                  sizes={SPRITE_SIZES}
                  src={item.image.src}
                  alt=""
                  draggable={false}
                  fetchPriority={i === start ? "high" : "auto"}
                  className="absolute top-0 left-0 w-[500%] max-w-none"
                  style={{
                    height: `${item.rows * 100}%`,
                    transform: frameTransform(
                      Math.round((item.frames - 1) / 2),
                      item.rows,
                    ),
                  }}
                />
              )}
            </div>
          ))}
        </div>
        <div className="relative z-3 -mt-7 flex gap-2.5">
          <label className="flex h-12 items-center gap-3 rounded-full border border-cybm-border bg-cybm-surface px-5 text-base font-semibold">
            Girar
            <input
              ref={slider}
              type="range"
              min={0}
              max={100}
              step={1}
              defaultValue={50}
              onChange={(event) => turnTo(Number(event.target.value) / 100)}
              className="h-11 w-[150px] cursor-pointer accent-cybm-ink"
            />
          </label>
          <Button
            variant="outline"
            onClick={togglePause}
            className="h-12 rounded-full border-cybm-border px-5 text-base font-semibold"
          >
            {paused ? "Seguir" : "Pausar"}
          </Button>
        </div>
      </div>

      <div
        ref={picker}
        role="group"
        aria-label="Elegir una pieza"
        className="relative z-3 flex flex-[1_1_100%] flex-wrap gap-2.5 pt-5 [scrollbar-width:none] max-[1100px]:gap-2 max-[640px]:order-4 max-[640px]:-mx-5 max-[640px]:basis-[calc(100%+40px)] max-[640px]:flex-nowrap max-[640px]:overflow-x-auto max-[640px]:px-5 max-[640px]:py-1"
      >
        {pieces.map((item, i) => (
          <Button
            key={item.campo}
            variant={i === index ? "default" : "outline"}
            aria-pressed={i === index}
            onClick={() => select(i)}
            className="h-14 gap-3 rounded-full border-cybm-border pr-[22px] pl-3.5 text-[17px] font-semibold max-[1100px]:gap-2 max-[1100px]:pr-3.5 max-[1100px]:pl-[9px] max-[1100px]:text-[15px]"
          >
            <svg
              aria-hidden="true"
              data-campo={item.campo}
              viewBox="-560 -560 1120 1120"
              className="size-[34px] max-[1100px]:size-7"
            >
              <path
                d={shapePath(mainRadii(item))}
                className="fill-(--campo-2)"
              />
            </svg>
            {item.category}
          </Button>
        ))}
      </div>
    </section>
  );
}

/** El estado de la subasta no va en el HTML: el texto cambia ya en el navegador. */
function AuctionCta() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted ? <LiveAuctionCta /> : "Ver la pieza";
}

function LiveAuctionCta() {
  const { status } = useCurrentAuction();
  return status === "live" ? "Entrar a la subasta" : "Ver la pieza";
}
