import { useRef, useState } from "react";

import { useMarket } from "@/components/market-context";
import { AddressForm } from "@/components/purchases/address-form";
import { Sheet } from "@/components/sheet";
import { Button, buttonVariants } from "@/components/ui/button";
import type { Address } from "@/lib/address";
import { countries, marketPath } from "@/lib/market";
import { cn } from "@/lib/utils";

interface AddressGateProps {
  /** Al guardarse, esto desaparece. */
  onSave: (address: Address) => Promise<void>;
  /** Recibe el foco cuando la dirección quedó guardada y esto desaparece. */
  onClosed: () => void;
}

/** Ocupa el lugar de los botones de puja hasta tener dirección en el país. */
export function AddressGate({ onSave, onClosed }: AddressGateProps) {
  const { country, t } = useMarket();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const other = countries.find((id) => id !== country) ?? country;

  return (
    <div className="flex flex-col gap-4 max-[900px]:gap-2.5">
      <div className="flex flex-col gap-1 rounded-cybm bg-cybm-mist p-3.5 max-[900px]:py-2.5">
        <h2 className="text-lg leading-6 font-semibold">{t.address.title}</h2>
        <p className="text-cybm-muted max-[900px]:text-[15px] max-[900px]:leading-[21px]">
          {t.address.body}
        </p>
      </div>
      <div className="flex flex-col gap-2.5">
        <Button
          ref={button}
          size="xl"
          onClick={() => setOpen(true)}
          className="w-full bg-(--bid-cta) hover:bg-(--bid-cta)/85"
        >
          {t.address.add}
        </Button>
        <a
          href={marketPath(other, "/drops")}
          className={cn(
            buttonVariants({ size: "lg", variant: "outline" }),
            "rounded-cybm font-semibold",
          )}
        >
          {t.address.otherAuction}
        </a>
      </div>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={t.address.formTitle}
        onClosed={() => (button.current ? button.current.focus() : onClosed())}
      >
        <div className="px-3">
          <AddressForm embedded onSave={onSave} />
        </div>
      </Sheet>
    </div>
  );
}
