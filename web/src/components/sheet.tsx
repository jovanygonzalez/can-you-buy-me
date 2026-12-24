import { X } from "lucide-react";
import { Dialog } from "radix-ui";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { useMarket } from "@/components/market-context";

interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** Lleva el foco a algún lado al cerrar: no siempre queda el botón que abrió. */
  onClosed: () => void;
  children: ReactNode;
}

/** Hoja que sube desde abajo en teléfono; ventana centrada en escritorio. */
export function Sheet({
  open,
  onOpenChange,
  title,
  onClosed,
  children,
}: SheetProps) {
  const { t } = useMarket();
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-cybm-ink/45 duration-200 motion-reduce:animate-none data-open:animate-in data-open:fade-in" />
        <Dialog.Content
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            onClosed();
          }}
          className="fixed z-50 flex flex-col gap-3.5 overflow-y-auto overscroll-contain bg-cybm-surface px-2 pt-3 pb-7 text-base text-cybm-ink outline-none motion-reduce:animate-none max-[640px]:inset-x-0 max-[640px]:bottom-0 max-[640px]:max-h-[90dvh] max-[640px]:rounded-t-cybm-media max-[640px]:duration-200 min-[641px]:top-1/2 min-[641px]:left-1/2 min-[641px]:max-h-[90dvh] min-[641px]:w-[600px] min-[641px]:max-w-[calc(100vw-64px)] min-[641px]:-translate-1/2 min-[641px]:rounded-cybm-card min-[641px]:shadow-cybm-card data-open:animate-in max-[640px]:data-open:slide-in-from-bottom min-[641px]:data-open:fade-in"
        >
          <div className="flex items-center justify-between pl-3">
            <Dialog.Title className="text-lg leading-6 font-semibold">
              {title}
            </Dialog.Title>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon" aria-label={t.close}>
                <X aria-hidden="true" className="size-5" strokeWidth={1.7} />
              </Button>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
