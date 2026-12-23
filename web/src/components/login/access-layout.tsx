import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export interface AccessPhoto {
  src: string;
  alt: string;
}

interface AccessLayoutProps {
  children: ReactNode;
  /** Panel gris de la derecha; en teléfono va debajo. */
  aside: ReactNode;
  /** En teléfono reemplaza al panel: la foto arriba y el contenido en una hoja. */
  phonePhoto?: AccessPhoto;
}

/** Dos columnas de las pantallas de acceso. */
export function AccessLayout({
  children,
  aside,
  phonePhoto,
}: AccessLayoutProps) {
  return (
    <div
      className={cn(
        "flex min-h-svh gap-4 p-4 max-[900px]:flex-col",
        phonePhoto && "max-[900px]:bg-cybm-mist max-[900px]:p-0",
      )}
    >
      <main
        className={cn(
          "flex min-w-0 flex-1 flex-col gap-10 px-4 py-6 max-[900px]:px-2",
          phonePhoto && "max-[900px]:gap-0 max-[900px]:p-0",
        )}
      >
        <a
          href="/"
          className={cn(
            "self-start text-[22px] leading-[27px] font-[650] tracking-[-0.02em]",
            phonePhoto && "max-[900px]:mx-5 max-[900px]:mt-4",
          )}
        >
          Can You Buy Me
        </a>
        {phonePhoto && (
          <div className="flex flex-1 items-center justify-center p-5 min-[900px]:hidden">
            <img
              src={phonePhoto.src}
              alt={phonePhoto.alt}
              className="h-[min(340px,40svh)] w-auto max-w-full object-contain"
            />
          </div>
        )}
        {children}
      </main>
      <aside
        className={cn(
          "flex min-w-0 flex-[1.35] flex-col rounded-cybm-media bg-cybm-mist max-[900px]:flex-none",
          phonePhoto && "max-[900px]:hidden",
        )}
      >
        {aside}
      </aside>
    </div>
  );
}
