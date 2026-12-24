import { useState, type FormEvent } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { bidderHref, type Bidder } from "@/lib/bidder";
import { closingParts, formatPrice, formatWeekdayTime } from "@/lib/format";
import { defaultCountry, defaultMarket } from "@/lib/market";
import { messages } from "@/lib/messages";
import {
  useCurrentAuction,
  type CurrentAuctionState,
} from "@/lib/use-current-auction";
import { cn } from "@/lib/utils";

interface AuctionBarProps {
  href: string;
  /** Nombre de la pieza en subasta. */
  title: string;
  photo: string;
}

type VisibleAuction = Extract<
  CurrentAuctionState,
  { status: "live" | "upcoming" | "closed" }
>;

const PILL = "rounded-full text-[17px] font-semibold";

const GROUND: Record<VisibleAuction["status"], string> = {
  live: "bg-(--campo-1) text-cybm-primary-ink",
  upcoming: "bg-cybm-mist",
  closed: "bg-(--campo-3)",
};

/** Estado de la subasta actual, arriba del inicio de la landing. */
export default function AuctionBar({ href, title, photo }: AuctionBarProps) {
  const auction = useCurrentAuction();
  // Mismo alto que el fallback de index.astro, para que nada salte.
  if (auction.status === "loading") {
    return <div className="h-[82px] max-[640px]:h-[236px]" />;
  }
  if (auction.status === "none" || auction.status === "failed") return null;

  return (
    <div
      data-campo="artesanias"
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-7 gap-y-3.5 rounded-[40px] py-3 pr-3.5 pl-6 max-[640px]:rounded-[30px] max-[640px]:px-4 max-[640px]:py-3.5",
        GROUND[auction.status],
      )}
    >
      <div className="flex min-w-0 flex-[1_1_380px] items-center gap-[18px] max-[1100px]:basis-[250px] max-[640px]:basis-full">
        <img
          src={photo}
          alt=""
          className="-mt-[34px] -mb-1.5 h-auto w-[74px] shrink-0"
        />
        <Headline auction={auction} title={title} />
      </div>
      <Details auction={auction} href={href} />
      {auction.status !== "live" && (
        <NotifyMe
          label={
            auction.status === "closed" ? "Avísame de la próxima" : "Avísame"
          }
        />
      )}
    </div>
  );
}

function BidderLink({ bidder: { id, alias } }: { bidder: Bidder }) {
  return (
    <>
      {!alias && "el "}
      <a
        href={bidderHref(id)}
        className="underline underline-offset-4 hover:no-underline"
      >
        {alias || `postor ${id}`}
      </a>
    </>
  );
}

function Headline({
  auction,
  title,
}: {
  auction: VisibleAuction;
  title: string;
}) {
  const piece = `${title[0].toLowerCase()}${title.slice(1)}`;
  const heading = {
    live: `En vivo: ${piece}`,
    upcoming: `Próxima subasta: ${piece}`,
    closed:
      auction.status === "closed" && auction.bidder === null
        ? `Terminó sin pujas: ${piece}`
        : `Ya tiene dueño: ${piece}`,
  }[auction.status];

  return (
    <div className="flex min-w-0 flex-col gap-0.5 text-base leading-[22px]">
      <strong className="flex items-center gap-2.5 text-lg leading-6 font-[650]">
        {auction.status === "live" && (
          <span
            aria-hidden="true"
            className="landing-pulse size-[11px] shrink-0 rounded-full bg-(--campo-2)"
          />
        )}
        {heading}
      </strong>
      {auction.status === "live" && (
        <span>
          {auction.bidder === null ? (
            "Todavía no hay pujas"
          ) : auction.bidder === "me" ? (
            "Vas ganando"
          ) : (
            <>
              Va ganando <BidderLink bidder={auction.bidder} />
            </>
          )}
        </span>
      )}
      {auction.status === "upcoming" && auction.opensAt && (
        <span className="text-cybm-muted">
          Abre el {formatWeekdayTime(auction.opensAt).toLowerCase()}
        </span>
      )}
      {auction.status === "closed" && auction.bidder !== null && (
        <span>
          {auction.bidder === "me" ? (
            "Ganaste tú."
          ) : (
            <>
              Ganó <BidderLink bidder={auction.bidder} />. Llegaste tarde.
            </>
          )}
        </span>
      )}
    </div>
  );
}

function Details({ auction, href }: { auction: VisibleAuction; href: string }) {
  if (auction.status === "upcoming") {
    return auction.opensAt && <OpeningClock seconds={auction.secondsLeft} />;
  }

  if (auction.status === "closed") {
    if (auction.bidder === null) return null;
    return (
      <div className="flex flex-col max-[640px]:w-full">
        <span className="text-sm leading-[18px]">Precio final</span>
        <span className="flex items-baseline gap-1.5">
          <span className="text-[32px] leading-9 font-bold tracking-[-0.03em]">
            {formatPrice(auction.finalPrice)}
          </span>
          <span className="text-sm">{defaultMarket.currency}</span>
        </span>
      </div>
    );
  }

  const closing = closingParts(
    auction.closesAt,
    auction.secondsLeft,
    messages[defaultCountry].status,
  );
  return (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-3 max-[640px]:w-full max-[640px]:justify-between">
      <div className="flex flex-col">
        <span className="text-sm leading-[18px]">
          {auction.bidder === null ? "Precio de salida" : "Puja actual"}
        </span>
        <span className="flex items-baseline gap-1.5">
          <span className="min-w-24 text-[38px] leading-10 font-bold tracking-[-0.03em]">
            {formatPrice(auction.amount)}
          </span>
          <span className="text-sm">{defaultMarket.currency}</span>
        </span>
      </div>
      <div
        role="timer"
        aria-label="Tiempo para que cierre la subasta"
        className="flex flex-col"
      >
        <span className="text-sm leading-[18px]">{closing.label}</span>
        <span className="min-w-[72px] text-[26px] leading-10 font-bold tracking-[-0.02em]">
          {closing.value}
        </span>
      </div>
      <a
        href={href}
        className={cn(
          buttonVariants({ variant: "outline" }),
          PILL,
          "h-[52px] border-transparent px-8 text-cybm-ink focus-visible:ring-cybm-primary-ink max-[640px]:flex-[1_1_100%]",
        )}
      >
        Pujar
      </a>
    </div>
  );
}

function OpeningClock({ seconds }: { seconds: number }) {
  const pad = (value: number) => String(value).padStart(2, "0");
  const units = [
    { label: "días", value: Math.floor(seconds / 86400) },
    { label: "h", value: Math.floor(seconds / 3600) % 24 },
    { label: "min", value: Math.floor(seconds / 60) % 60 },
    { label: "s", value: seconds % 60 },
  ];
  return (
    <div
      role="timer"
      aria-label="Tiempo para que abra la subasta"
      className="flex gap-3 max-[640px]:w-full max-[640px]:justify-around"
    >
      {units.map(({ label, value }) => (
        <span key={label} className="flex min-w-[38px] flex-col items-center">
          <span className="text-[26px] leading-7 font-bold tracking-[-0.02em]">
            {pad(value)}
          </span>
          <span className="text-[13px] leading-4 text-cybm-muted">{label}</span>
        </span>
      ))}
    </div>
  );
}

/** Simulado: confirma, pero el correo no se guarda en ningún lado todavía. */
function NotifyMe({ label }: { label: string }) {
  const [step, setStep] = useState<"idle" | "form" | "done">("idle");

  if (step === "done") {
    return (
      <span role="status" className="px-[18px] text-[17px] font-semibold">
        Te avisamos. Luego no digas que no.
      </span>
    );
  }

  if (step === "idle") {
    return (
      <Button
        className={cn(PILL, "h-[52px] px-7 max-[640px]:w-full")}
        onClick={() => setStep("form")}
      >
        {label}
      </Button>
    );
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setStep("done");
  };
  return (
    <form
      onSubmit={submit}
      className="flex flex-wrap items-center gap-2 max-[640px]:w-full"
    >
      <label htmlFor="correo-aviso" className="text-base font-semibold">
        Tu correo
      </label>
      <Input
        id="correo-aviso"
        type="email"
        required
        autoFocus
        autoComplete="email"
        className="h-[50px] w-[210px] rounded-full bg-cybm-bg px-[18px] text-base max-[640px]:flex-[1_1_100%] md:text-base"
      />
      <Button
        type="submit"
        className={cn(PILL, "h-[50px] px-6 max-[640px]:flex-[1_1_100%]")}
      >
        Listo
      </Button>
    </form>
  );
}
