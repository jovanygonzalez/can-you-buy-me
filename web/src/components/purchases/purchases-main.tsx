import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";

/** El `<main>` de /account/compras. También se usa sin contenido mientras carga. */
export function PurchasesMain({ children }: { children?: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-[1064px] flex-col gap-12 px-8 pt-12 pb-20 max-[900px]:gap-8 max-[900px]:px-4 max-[900px]:pt-8">
      <div className="flex flex-col items-start gap-1">
        <a
          href="/account"
          className="-ml-1 flex h-11 items-center gap-1 font-semibold hover:text-cybm-muted"
        >
          <ChevronLeft
            aria-hidden="true"
            className="size-5"
            strokeWidth={1.7}
          />
          Mi cuenta
        </a>
        <h1 className="text-[42px] leading-[48px] font-[650] tracking-[-0.02em]">
          Mis compras
        </h1>
      </div>
      {children}
    </main>
  );
}
