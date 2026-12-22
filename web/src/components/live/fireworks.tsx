import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

/** Segundos: despegue de cada cohete, duración del ascenso y fin del show. */
const LAUNCHES = [0.2, 0.55, 1, 1.45, 1.7, 2.2, 2.6, 3.2, 3.3, 3.4];
const RISE = 0.8;
const END = 6.6;
const FADE_OUT = 0.6;
const SPARKS = 170;
const MAX_PIXELS = 5e6;

/** Dónde estalla cada cohete, en fracciones de la ventana. */
const SPOTS = [
  [0.3, 0.3],
  [0.72, 0.22],
  [0.5, 0.4],
  [0.14, 0.2],
  [0.88, 0.38],
  [0.4, 0.16],
  [0.62, 0.3],
  [0.22, 0.42],
  [0.78, 0.16],
  [0.5, 0.24],
];

interface Spark {
  vx: number;
  vy: number;
  life: number;
  width: number;
  color: string;
}

interface Shell {
  launch: number;
  fromX: number;
  x: number;
  y: number;
  color: string;
  sparks: Spark[];
}

function makeShells(width: number, height: number, colors: string[]): Shell[] {
  const span = Math.min(width, height * 1.5);
  return LAUNCHES.map((launch, i) => {
    const x = (SPOTS[i][0] + (Math.random() - 0.5) * 0.06) * width;
    const y = (SPOTS[i][1] + (Math.random() - 0.5) * 0.06) * height;
    const color = colors[i % colors.length];
    const second = colors[(i + colors.length - 1) % colors.length];
    const reach = span * (0.95 + Math.random() * 0.5);
    const sparks = Array.from({ length: SPARKS }, (_, k) => {
      const angle = Math.random() * Math.PI * 2;
      const speed = reach * (0.35 + 0.65 * Math.sqrt(Math.random()));
      return {
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1.5 + Math.random() * 1.1,
        width: 1.1 + Math.random() * 1.3,
        color: k % 3 ? color : second,
      };
    });
    const fromX = x + (Math.random() - 0.5) * width * 0.12;
    return { launch, fromX, x, y, color, sparks };
  });
}

/** Posición de una chispa `t` segundos después del estallido. */
function sparkAt(shell: Shell, spark: Spark, t: number): [number, number] {
  const drag = (1 - Math.exp(-3.4 * t)) / 3.4;
  return [
    shell.x + spark.vx * drag,
    shell.y + spark.vy * drag + 34 * t * t,
  ];
}

/**
 * Celebración al ganar. Un toque la termina antes. Con "reducir movimiento"
 * activo no dibuja nada.
 */
export function Fireworks({ onDone }: { onDone: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!canvas || !ctx || reduced.matches) {
      onDoneRef.current();
      return;
    }

    const width = window.innerWidth;
    const height = window.innerHeight;
    const scale = Math.min(
      window.devicePixelRatio || 1,
      2,
      Math.sqrt(MAX_PIXELS / (width * height)),
    );
    canvas.width = width * scale;
    canvas.height = height * scale;
    ctx.lineCap = "round";

    const styles = getComputedStyle(document.documentElement);
    const token = (name: string) => styles.getPropertyValue(name).trim();
    const night = token("--fiesta-noche");
    const shells = makeShells(width, height, [
      token("--fiesta-1"),
      token("--fiesta-2"),
      token("--fiesta-3"),
      token("--fiesta-4"),
      token("--fiesta-2"),
    ]);
    const glow = Math.min(width, height * 1.5) * 0.32;

    const line = (from: [number, number], to: [number, number]) => {
      ctx.beginPath();
      ctx.moveTo(...from);
      ctx.lineTo(...to);
      ctx.stroke();
    };

    const start = performance.now();
    let end = END;
    const skip = () => {
      end = Math.min(end, (performance.now() - start) / 1000 + 0.5);
    };
    window.addEventListener("pointerdown", skip, { once: true });

    let raf = requestAnimationFrame(function draw(now) {
      const time = Math.max(0, (now - start) / 1000);
      const veil = Math.max(
        0,
        Math.min(1, time / 0.35, (end - time) / FADE_OUT),
      );

      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.globalAlpha = veil * 0.93;
      ctx.fillStyle = night;
      ctx.fillRect(0, 0, width, height);

      for (const shell of shells) {
        const t = time - shell.launch;
        if (t < 0) continue;

        if (t < RISE) {
          const at = (seconds: number): [number, number] => {
            const k = 1 - (1 - Math.max(0, seconds) / RISE) ** 2;
            return [
              shell.fromX + (shell.x - shell.fromX) * k,
              height + (shell.y - height) * k,
            ];
          };
          ctx.globalAlpha = 0.9 * veil;
          ctx.strokeStyle = shell.color;
          ctx.lineWidth = 2.4;
          line(at(t - 0.07), at(t));
          continue;
        }

        const burst = t - RISE;
        if (burst < 0.3) {
          const flash = ctx.createRadialGradient(
            shell.x,
            shell.y,
            0,
            shell.x,
            shell.y,
            glow,
          );
          flash.addColorStop(0, shell.color);
          flash.addColorStop(1, "transparent");
          ctx.globalAlpha = (1 - burst / 0.3) * 0.5 * veil;
          ctx.fillStyle = flash;
          ctx.fillRect(0, 0, width, height);
        }

        for (const spark of shell.sparks) {
          if (burst > spark.life) continue;
          const [x, y] = sparkAt(shell, spark, burst);
          const trail = 0.05 + 0.16 * Math.min(1, burst * 2);
          const tail = sparkAt(shell, spark, Math.max(0, burst - trail));
          const left = 1 - burst / spark.life;
          const twinkle =
            left < 0.4 ? 0.55 + 0.45 * Math.sin(burst * 40 + spark.vx) : 1;
          const alpha = Math.min(1, left * 1.6) * veil * twinkle;

          ctx.strokeStyle = spark.color;
          ctx.globalAlpha = alpha * 0.22;
          ctx.lineWidth = spark.width * 4;
          line(tail, [x + 0.1, y]);
          ctx.globalAlpha = alpha;
          ctx.lineWidth = spark.width;
          line(tail, [x + 0.1, y]);
        }
      }

      if (time < end) raf = requestAnimationFrame(draw);
      else onDoneRef.current();
    });

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointerdown", skip);
    };
  }, []);

  // En <body> para que ningún contenedor de la página lo recorte.
  return createPortal(
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-20 size-full"
    />,
    document.body,
  );
}
