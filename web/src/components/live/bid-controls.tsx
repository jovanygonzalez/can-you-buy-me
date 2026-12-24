import { X } from "lucide-react";
import { useId, useState, type KeyboardEvent } from "react";

import { BidNote, type Note } from "@/components/live/bid-note";
import { useMarket } from "@/components/market-context";
import { Button } from "@/components/ui/button";
import { formatNumber, formatPrice } from "@/lib/format";
import { MAX_BID_DIGITS, readPendingBid } from "@/lib/next-path";
import { cn } from "@/lib/utils";

/** Desde este múltiplo de la puja actual se pide confirmar (¿un cero de más?). */
const CONFIRM_FROM = 3;

/** Montos rápidos, en múltiplos de la subida mínima. */
const RAISE_STEPS = [1, 2, 5];
/** Sin pujas también se puede ofrecer el precio de salida. */
const OPENING_STEPS = [0, 1, 2];

type Mode = "quick" | "custom" | "confirm";

interface BidControlsProps {
  /** La puja más alta o, si no hay ninguna, el precio de salida. */
  currentAmount: number;
  hasBids: boolean;
  minRaise: number;
  winning: boolean;
  /** Hay una puja esperando respuesta. */
  sending: boolean;
  /** Nota del momento de la subasta; el monto libre muestra la suya. */
  note: Note | null;
  placeBid: (amount: number) => void;
}

/** Montos rápidos, monto libre y confirmación de montos muy altos. */
export function BidControls({
  currentAmount,
  hasBids,
  minRaise,
  winning,
  sending,
  note,
  placeBid,
}: BidControlsProps) {
  const { market, t } = useMarket();
  const steps = hasBids ? RAISE_STEPS : OPENING_STEPS;
  const raises = steps.map((step) => step * minRaise);
  const price = (value: number) => formatPrice(value, market);

  // Al volver de entrar: el monto rápido elegido o, si no era uno, el campo libre.
  const [pending] = useState(() => readPendingBid(window.location.search));
  const pendingRaise = raises.find(
    (value) => currentAmount + value === pending,
  );
  const pendingCustom = pending !== null && pendingRaise === undefined;

  const [mode, setMode] = useState<Mode>(pendingCustom ? "custom" : "quick");
  const [chosenRaise, setRaise] = useState(pendingRaise ?? raises[0]);
  // Con la primera puja cambian los montos rápidos.
  const raise = raises.includes(chosenRaise) ? chosenRaise : raises[0];
  const [typed, setTyped] = useState(pendingCustom ? pending : 0);
  // Al volver del monto libre el foco regresa a "Otro", no al inicio de la página.
  const [returning, setReturning] = useState(pendingCustom);
  const noteId = useId();

  const minimum = hasBids ? currentAmount + minRaise : currentAmount;
  const custom = mode === "custom";
  const amount = custom ? typed : currentAmount + raise;
  const tooLow = custom && typed < minimum;

  function openCustom() {
    setTyped(0);
    setReturning(true);
    setMode("custom");
  }

  function submit() {
    if (tooLow || sending) return;
    if (custom && typed >= currentAmount * CONFIRM_FROM) {
      setMode("confirm");
      return;
    }
    placeBid(amount);
    setMode("quick");
  }

  function confirm() {
    // Si mientras tanto la superaron, vuelve al campo con el nuevo mínimo.
    if (typed < minimum) {
      setMode("custom");
      return;
    }
    placeBid(typed);
    setMode("quick");
  }

  function onFieldKeyDown(event: KeyboardEvent) {
    if (event.key !== "Enter" && event.key !== "Escape") return;
    // Evita que la misma tecla active el botón que recibe el foco.
    event.preventDefault();
    if (event.key === "Escape") setMode("quick");
    else if (!event.repeat) submit();
  }

  if (mode === "confirm") {
    const times = Math.round((typed / currentAmount) * 10) / 10;
    return (
      <div className="flex flex-col gap-4 max-[900px]:gap-2.5">
        <div role="alert" className="flex h-12 flex-col justify-center">
          <p className="text-xl leading-[26px] font-bold">
            {t.bid.confirm(price(typed))}
          </p>
          <p className="text-[15px] leading-[21px] text-cybm-muted">
            {t.bid.times(times.toLocaleString(market.lang))}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            size="xl"
            variant="outline"
            autoFocus
            onClick={() => setMode("custom")}
            className="flex-1 border-cybm-ink"
          >
            {t.bid.fix}
          </Button>
          <Button
            size="xl"
            // Un doble clic en "Pujar" no debe saltarse la confirmación.
            onClick={(event) => event.detail <= 1 && confirm()}
            className="flex-1 bg-(--bid-cta) hover:bg-(--bid-cta)/85"
          >
            {t.bid.confirmYes}
          </Button>
        </div>
        <BidNote note={note} />
      </div>
    );
  }

  const invalid = tooLow && typed > 0;
  const customNote: Note = invalid
    ? {
        text: t.bid.tooLow(price(minimum)),
        tone: "danger",
      }
    : { text: t.bid.from(price(minimum)), tone: "muted" };

  return (
    <div className="flex flex-col gap-4 max-[900px]:gap-2.5">
      {/* Las key evitan que React reutilice botones: autoFocus exige montarlos. */}
      {custom ? (
        <div key="custom" className="flex gap-2">
          <label
            className={cn(
              "flex h-12 min-w-0 flex-1 items-center gap-1 rounded-cybm border-2 border-cybm-ink px-3.5 text-xl font-bold focus-within:ring-3 focus-within:ring-ring/50",
              invalid && "border-cybm-danger",
            )}
          >
            <span aria-hidden="true">{market.symbol.trim()}</span>
            <input
              autoFocus
              type="text"
              inputMode="numeric"
              autoComplete="off"
              aria-label={t.bid.field}
              aria-invalid={invalid}
              aria-describedby={noteId}
              placeholder={formatNumber(minimum, market)}
              value={typed ? formatNumber(typed, market) : ""}
              onChange={(event) => {
                const digits = event.target.value.replace(/\D/g, "");
                setTyped(Number(digits.slice(0, MAX_BID_DIGITS)));
              }}
              onKeyDown={onFieldKeyDown}
              className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-cybm-muted"
            />
          </label>
          <Button
            variant="outline"
            size="icon-lg"
            aria-label={t.bid.backToRaises}
            onClick={() => setMode("quick")}
          >
            <X aria-hidden="true" className="size-5" strokeWidth={1.8} />
          </Button>
        </div>
      ) : (
        <div
          key="quick"
          role="group"
          aria-label={t.bid.raiseBy}
          className="flex gap-2"
        >
          {raises.map((value) => (
            <Button
              key={value}
              variant="outline"
              aria-pressed={value === raise}
              onClick={() => setRaise(value)}
              className="h-12 flex-1 rounded-(--radius-cybm) px-0 text-base font-semibold aria-pressed:border-cybm-ink aria-pressed:inset-ring aria-pressed:inset-ring-cybm-ink"
            >
              {value === 0 ? price(currentAmount) : `+ ${price(value)}`}
            </Button>
          ))}
          <Button
            variant="outline"
            autoFocus={returning}
            onClick={openCustom}
            className="h-12 flex-1 rounded-(--radius-cybm) px-0 text-base font-semibold"
          >
            {t.bid.other}
          </Button>
        </div>
      )}
      <Button
        size="xl"
        aria-disabled={tooLow || sending}
        onClick={submit}
        className="w-full bg-(--bid-cta) hover:bg-(--bid-cta)/85 aria-disabled:cursor-not-allowed aria-disabled:bg-cybm-border aria-disabled:text-cybm-muted"
      >
        {custom && !typed
          ? t.bid.type
          : winning
            ? t.bid.raiseTo(price(amount))
            : t.bid.place(price(amount))}
      </Button>
      <BidNote id={noteId} note={custom ? customNote : note} />
    </div>
  );
}
