import { Search } from "lucide-react";
import { useRef, useState } from "react";

import { Pagination } from "@/components/catalog/pagination";
import {
  DROP_GRID,
  DropCard,
  type DropCardData,
} from "@/components/drop-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { matchesSearch } from "@/lib/search";

export interface SearchableLot extends DropCardData {
  /** Texto en el que busca el buscador. */
  searchText: string;
}

interface PastLotsProps {
  /** Todos los lotes, no solo los de esta página: se busca en todos. */
  lots: SearchableLot[];
  page: number;
  perPage: number;
}

function resultText(count: number, query: string): string {
  if (count === 0) {
    return `No hay piezas con “${query}”. Prueba con otra palabra.`;
  }
  return `${count} ${count === 1 ? "pieza" : "piezas"} con “${query}”`;
}

/** Piezas ya subastadas, con buscador y páginas. */
export default function PastLots({ lots, page, perPage }: PastLotsProps) {
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const query = text.trim();
  const visible = query
    ? lots.filter((lot) => matchesSearch(lot.searchText, query))
    : lots.slice((page - 1) * perPage, page * perPage);
  const pageCount = Math.ceil(lots.length / perPage);

  // El botón desaparece al limpiar; el foco regresa al buscador.
  function clear() {
    setText("");
    input.current?.focus();
  }

  // Desde la página 2 no hay otro título arriba: este es el principal.
  const Heading = page === 1 ? "h2" : "h1";

  return (
    <section aria-labelledby="pasadas" className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-5">
        <Heading
          id="pasadas"
          className={
            page === 1
              ? "text-[29px] leading-[1.15] font-[650] tracking-[-0.02em]"
              : "text-[clamp(36px,4vw,42px)] leading-[1.12] font-[650] tracking-[-0.02em]"
          }
        >
          Piezas subastadas
        </Heading>
        <div className="relative min-w-[min(280px,100%)] flex-[0_1_384px]">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-3.5 left-3.5 size-5 text-cybm-muted"
            strokeWidth={1.7}
          />
          <Input
            ref={input}
            type="search"
            aria-label="Buscar en piezas subastadas"
            placeholder="Busca por nombre o material"
            value={text}
            onChange={(event) => setText(event.target.value)}
            className="h-12 pr-3.5 pl-11 md:text-base"
          />
        </div>
      </div>

      {/* Siempre presente para que el lector de pantalla anuncie los cambios. */}
      <div
        aria-live="polite"
        className="flex flex-wrap items-center gap-x-4 gap-y-1 empty:hidden"
      >
        {query && (
          <>
            <p className="text-cybm-muted">
              {resultText(visible.length, query)}
            </p>
            <Button
              variant="link"
              onClick={clear}
              className="px-0 text-base font-semibold underline"
            >
              Ver todas
            </Button>
          </>
        )}
      </div>

      {visible.length > 0 && (
        <div className={DROP_GRID}>
          {visible.map(({ searchText, ...lot }) => (
            <DropCard key={lot.lot} {...lot} />
          ))}
        </div>
      )}

      {!query && pageCount > 1 && (
        <Pagination page={page} pageCount={pageCount} />
      )}
    </section>
  );
}
