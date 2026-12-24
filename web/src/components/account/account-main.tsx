import type { ReactNode } from "react";

/** El `<main>` de /account. También se usa sin contenido mientras carga. */
export function AccountMain({ children }: { children?: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-[1064px] flex-col gap-10 px-8 pt-12 pb-20 max-[900px]:px-4 max-[900px]:pt-8">
      <h1 className="text-[42px] leading-[48px] font-[650] tracking-[-0.02em]">
        Mi cuenta
      </h1>
      {children}
    </main>
  );
}
