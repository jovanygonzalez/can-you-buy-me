import { useMarket } from "@/components/market-context";
import type { Messages } from "@/lib/messages";

interface CountdownProps {
  /** Segundos que faltan. El reloj lo lleva la página; aquí solo se dibuja. */
  seconds: number;
  label?: string;
  size?: "default" | "sm";
}

interface Unit {
  value: string;
  short: string;
  long: string;
}

const pad = (value: number) => String(value).padStart(2, "0");

/** Tres unidades: días, horas y minutos; el último día, horas a segundos. */
function unitsOf(seconds: number, words: Messages["countdown"]): Unit[] {
  const total = Math.max(0, Math.floor(seconds));
  const days = Math.floor(total / 86400);
  const hours = pad(Math.floor((total % 86400) / 3600));
  const minutes = pad(Math.floor((total % 3600) / 60));
  const clock = [
    { value: hours, short: "h", long: words.hours },
    { value: minutes, short: "min", long: words.minutes },
  ];
  return days > 0
    ? [{ value: String(days), short: "d", long: words.days }, ...clock]
    : [...clock, { value: pad(total % 60), short: "s", long: words.seconds }];
}

/** Tiempo para que abra un drop. El cierre de una subasta lo muestra BidCard. */
export function Countdown({
  seconds,
  label: customLabel,
  size = "default",
}: CountdownProps) {
  const { t } = useMarket();
  const label = customLabel ?? t.countdown.opensIn;
  const units = unitsOf(seconds, t.countdown);

  if (size === "sm") {
    return (
      <p className="text-[15px] leading-[21px] text-cybm-muted">
        {label}{" "}
        <span className="font-bold text-cybm-ink">
          {units.map(({ value, short }) => `${value} ${short}`).join(" ")}
        </span>
      </p>
    );
  }

  const spoken = units
    .map(({ value, long }) => `${Number(value)} ${long}`)
    .join(", ");

  return (
    <div role="timer" aria-label={`${label} ${spoken}`}>
      <p
        aria-hidden="true"
        className="text-[15px] leading-[21px] text-cybm-muted"
      >
        {label}
      </p>
      <p aria-hidden="true" className="flex flex-wrap items-baseline gap-x-4">
        {units.map(({ value, short }) => (
          <span key={short} className="flex items-baseline gap-1">
            <span className="text-[60px] leading-[63px] font-bold tracking-[-0.03em]">
              {value}
            </span>
            <span className="text-base text-cybm-muted">{short}</span>
          </span>
        ))}
      </p>
    </div>
  );
}
