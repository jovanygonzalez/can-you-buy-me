import { ChevronLeft, ChevronRight } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface PaginationProps {
  page: number;
  pageCount: number;
}

const pageHref = (page: number) =>
  page === 1 ? "/drops" : `/drops/pagina/${page}`;

/** Primera, última y tres alrededor de la actual; `null` es un salto. */
function pageItems(page: number, pageCount: number): (number | null)[] {
  const first = Math.max(1, Math.min(page - 1, pageCount - 2));
  const shown = [1, first, first + 1, first + 2, pageCount].filter(
    (item, i, all) => item <= pageCount && all.indexOf(item) === i,
  );
  return shown.flatMap((item, i) => {
    const gap = i === 0 ? 1 : item - shown[i - 1];
    if (gap === 1) return [item];
    // Un salto de una sola página se muestra completo.
    return gap === 2 ? [item - 1, item] : [null, item];
  });
}

const stepClass = cn(
  buttonVariants({ size: "lg", variant: "outline" }),
  "min-w-[124px] gap-1.5 px-4 font-semibold",
);

export function Pagination({ page, pageCount }: PaginationProps) {
  return (
    <nav
      aria-label="Páginas"
      className="flex items-center justify-between gap-3 border-t border-cybm-border pt-6"
    >
      {page > 1 ? (
        <a rel="prev" href={pageHref(page - 1)} className={stepClass}>
          <ChevronLeft
            aria-hidden="true"
            className="size-5"
            strokeWidth={1.7}
          />
          Anterior
        </a>
      ) : (
        <span className="min-w-[124px]" />
      )}
      <ul className="flex items-center gap-1 max-[640px]:hidden">
        {pageItems(page, pageCount).map((item, i) =>
          item === null ? (
            <li
              key={`salto-${i}`}
              aria-hidden="true"
              className="w-8 text-center text-cybm-muted"
            >
              …
            </li>
          ) : (
            <li key={item}>
              <a
                href={pageHref(item)}
                aria-label={`Página ${item}`}
                aria-current={item === page ? "page" : undefined}
                className={cn(
                  buttonVariants({
                    variant: item === page ? "default" : "ghost",
                  }),
                  "min-w-11 px-0 text-base",
                )}
              >
                {item}
              </a>
            </li>
          ),
        )}
      </ul>
      <span className="text-cybm-muted min-[641px]:hidden">
        {page} de {pageCount}
      </span>
      {page < pageCount ? (
        <a rel="next" href={pageHref(page + 1)} className={stepClass}>
          Siguiente
          <ChevronRight
            aria-hidden="true"
            className="size-5"
            strokeWidth={1.7}
          />
        </a>
      ) : (
        <span className="min-w-[124px]" />
      )}
    </nav>
  );
}
