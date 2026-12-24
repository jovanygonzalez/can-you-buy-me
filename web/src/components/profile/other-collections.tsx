import { SECTION_HEADING } from "@/components/piece/heading";
import type { PieceMap } from "@/components/profile/piece-info";
import { bidderHref, bidderName } from "@/lib/bidder";
import { messages } from "@/lib/messages";
import type { Collection } from "@/lib/mock/profiles";
import { BIDDER_NUMBER } from "@/lib/mock/session";

/** Las que caben en una repisa chica. */
const MAX_PHOTOS = 4;

interface OtherCollectionsProps {
  collections: Collection[];
  pieces: PieceMap;
}

/** Repisas de otras personas, para que un perfil sin pujas no termine ahí. */
export function OtherCollections({
  collections,
  pieces,
}: OtherCollectionsProps) {
  return (
    <section aria-labelledby="otras" className="flex flex-col gap-8">
      <h2 id="otras" className={SECTION_HEADING}>
        Otras colecciones
      </h2>
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] gap-x-6 gap-y-8">
        {collections.map(({ bidder, pieceIds }) => {
          const mine = bidder === "me";
          const id = mine ? BIDDER_NUMBER : bidder.id;
          const photos = pieceIds.slice(0, MAX_PHOTOS);
          return (
            <li key={id}>
              <a
                href={bidderHref(id)}
                className="group/shelf flex flex-col gap-3.5 rounded-cybm outline-offset-4 focus-visible:outline-3 focus-visible:outline-cybm-ink"
              >
                <span className="flex h-[148px] items-end justify-center gap-3.5 rounded-t-cybm-card border-b-4 border-cybm-ink bg-cybm-mist px-5 pt-6">
                  {photos.map((pieceId) => (
                    <img
                      key={pieceId}
                      src={pieces[pieceId].photo.src}
                      alt=""
                      className="max-h-full min-w-0 object-contain"
                      style={{ maxWidth: `${88 / photos.length}%` }}
                    />
                  ))}
                </span>
                <span className="flex justify-between gap-4 leading-6">
                  <span className="min-w-0 truncate text-lg font-semibold underline-offset-4 group-hover/shelf:underline">
                    {mine
                      ? messages.MX.bid.you
                      : bidderName(bidder, messages.MX)}
                  </span>
                  <span className="shrink-0 text-cybm-muted">
                    {pieceIds.length}{" "}
                    {pieceIds.length === 1 ? "pieza" : "piezas"}
                  </span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
