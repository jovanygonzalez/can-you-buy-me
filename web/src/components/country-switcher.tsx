import { Check, ChevronDown } from "lucide-react";
import { Popover } from "radix-ui";
import { useRef, useState } from "react";

import { MarketProvider, useMarket } from "@/components/market-context";
import { Sheet } from "@/components/sheet";
import { buttonVariants } from "@/components/ui/button";
import { formatClosing, formatWeekdayTime } from "@/lib/format";
import { marketPath, markets, type Country } from "@/lib/market";
import { useCurrentAuction } from "@/lib/use-current-auction";
import { cn } from "@/lib/utils";

export interface CountryOption {
  country: Country;
  /** Pieza actual de ese país, en el idioma de la página. */
  piece: string;
  photo: string;
}

interface CountrySwitcherProps {
  /** País de la página. */
  country: Country;
  options: CountryOption[];
}

const PHONE = "(max-width: 640px)";

/** Cambia de subasta. El país define también el idioma y la moneda. */
export default function CountrySwitcher({
  country,
  options,
}: CountrySwitcherProps) {
  return (
    <MarketProvider country={country}>
      <Switcher options={options} />
    </MarketProvider>
  );
}

function Switcher({ options }: { options: CountryOption[] }) {
  const { market, t } = useMarket();
  const [open, setOpen] = useState<"popover" | "sheet" | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  function toggle(next: boolean) {
    if (!next) setOpen(null);
    else setOpen(window.matchMedia(PHONE).matches ? "sheet" : "popover");
  }

  return (
    <>
      <Popover.Root open={open === "popover"} onOpenChange={toggle}>
        <Popover.Trigger
          ref={trigger}
          aria-label={t.switcher.trigger + market.name}
          className={cn(
            buttonVariants({ variant: "outline" }),
            "rounded-cybm pr-3 pl-4 text-base font-semibold",
          )}
        >
          {market.name}
          <ChevronDown aria-hidden="true" className="size-[18px]" />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={8}
            collisionPadding={16}
            aria-label={t.switcher.question}
            className="z-50 flex w-[400px] max-w-[calc(100vw-32px)] flex-col gap-3.5 rounded-cybm-card border border-cybm-border bg-cybm-surface px-3 py-5 text-cybm-ink shadow-cybm-card outline-none"
          >
            <h2 className="px-3 text-lg leading-6 font-semibold">
              {t.switcher.question}
            </h2>
            <Countries options={options} />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <Sheet
        open={open === "sheet"}
        onOpenChange={toggle}
        title={t.switcher.question}
        onClosed={() => trigger.current?.focus()}
      >
        <Countries options={options} />
      </Sheet>
    </>
  );
}

/** Se monta al abrir: así los relojes nunca llegan al HTML. */
function Countries({ options }: { options: CountryOption[] }) {
  const { t } = useMarket();
  return (
    <>
      <ul className="flex flex-col gap-1">
        {options.map((option) => (
          <li key={option.country}>
            <CountryLink {...option} />
          </li>
        ))}
      </ul>
      <p className="px-3 text-[15px] leading-[21px] text-cybm-muted">
        {t.switcher.sameAccount}
      </p>
    </>
  );
}

function CountryLink({ country, piece, photo }: CountryOption) {
  const { country: pageCountry, market, t } = useMarket();
  const auction = useCurrentAuction(country, pageCountry);
  const current = country === pageCountry;
  // Si no se pudo leer, no se sabe: se muestra la pieza sin decir su hora.
  const over = auction.status === "none" || auction.status === "closed";

  return (
    <a
      href={marketPath(country, "/drops")}
      aria-current={current || undefined}
      className={cn(
        "flex items-center gap-3.5 rounded-cybm p-3 outline-none hover:bg-cybm-mist focus-visible:ring-3 focus-visible:ring-cybm-ink",
        current && "bg-cybm-mist",
      )}
    >
      {!over && (
        <span
          className={cn(
            "size-16 shrink-0 rounded-cybm p-1.5",
            current ? "bg-cybm-surface" : "bg-cybm-mist",
          )}
        >
          <img src={photo} alt="" className="size-full object-contain" />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col text-[15px] leading-[21px]">
        <span className="text-lg leading-6 font-semibold">
          {markets[country].name}
        </span>
        {!over && <span>{piece}</span>}
        <span className="min-h-[21px] text-cybm-muted">
          {auction.status === "live" &&
            formatClosing(
              auction.closesAt,
              auction.secondsLeft,
              t.status,
              market,
            )}
          {auction.status === "upcoming" &&
            auction.opensAt &&
            formatWeekdayTime(auction.opensAt, market)}
          {over && t.catalog.noneTitle}
        </span>
      </span>
      {current && (
        <Check
          aria-hidden="true"
          className="size-5 shrink-0"
          strokeWidth={1.7}
        />
      )}
    </a>
  );
}
