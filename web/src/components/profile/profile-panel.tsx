import { useState } from "react";

import { BidLog } from "@/components/profile/bid-log";
import { Habits } from "@/components/profile/habits";
import { HeadToHead } from "@/components/profile/head-to-head";
import { LiveSlot } from "@/components/profile/live-slot";
import { OtherCollections } from "@/components/profile/other-collections";
import type { PieceMap } from "@/components/profile/piece-info";
import { EmptyShelf, Shelf } from "@/components/profile/shelf";
import { buttonVariants } from "@/components/ui/button";
import { bidderBadge, bidderHref, bidderName } from "@/lib/bidder";
import { messages } from "@/lib/messages";
import {
  otherCollections,
  readProfile,
  useProfileAuction,
  type Profile,
} from "@/lib/mock/profiles";
import { BIDDER_NUMBER } from "@/lib/mock/session";
import { useSession } from "@/lib/use-session";

interface ProfilePanelProps {
  /** Por id. */
  pieces: PieceMap;
  /** La pieza que se subasta ahora. */
  currentId: number;
}

function since({ joinedAt, bidder, wins, lostBids }: Profile): string {
  const month = joinedAt.toLocaleDateString("es-MX", { month: "long" });
  const date = `${month} de ${joinedAt.getFullYear()}`;
  if (wins.length + lostBids.length === 0) return `Llegó en ${date}`;
  const active = `Puja desde ${date}`;
  // Sin alias, su número ya es el título.
  return bidder.alias ? `Postor ${bidder.id}. ${active}` : active;
}

function emptyShelfText(auctions: number, leads: boolean): string {
  if (auctions === 0) return "Las piezas que gane aparecerán en esta repisa.";
  const count = auctions === 1 ? "una subasta" : `${auctions} subastas`;
  return `Ha pujado en ${count}${leads ? " y va ganando la de hoy" : ""}.`;
}

/**
 * Isla de /postor: lo que un usuario ve de otro. Se monta con client:only
 * porque depende de `?id=`, de la sesión y de la subasta en vivo. Lo que
 * compara contigo solo aparece con sesión.
 */
export default function ProfilePanel({ pieces, currentId }: ProfilePanelProps) {
  const [profile] = useState(readProfile);
  const signedIn = useSession() === "in";
  const auction = useProfileAuction(profile);

  if (!profile) {
    return (
      <div className="flex flex-col items-start gap-4">
        <h1 className="text-[42px] leading-[47px] font-[650] tracking-[-0.02em]">
          No encontramos este perfil
        </h1>
        <p className="leading-[25px] text-cybm-muted">
          Revisa que el enlace esté completo.
        </p>
        <a href="/drops" className={buttonVariants({ size: "xl" })}>
          Ver las subastas
        </a>
      </div>
    );
  }

  const { bidder, wins, lostBids, habits } = profile;
  const name = bidderName(bidder, messages.MX);
  const crossings = signedIn ? profile.crossings : [];
  const wonAgainstYou = new Set(
    crossings
      .filter(({ yourBid, theirBid }) => theirBid > yourBid)
      .map(({ pieceId }) => pieceId),
  );
  const live = auction.status === "live";
  const leads =
    live &&
    auction.bidder !== null &&
    auction.bidder !== "me" &&
    auction.bidder.id === bidder.id;

  return (
    <>
      <section
        aria-label={`Colección de ${name}`}
        className="flex flex-col gap-10"
      >
        <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-7">
          <div className="flex min-w-0 items-center gap-5">
            <span
              aria-hidden="true"
              className="flex size-18 shrink-0 items-center justify-center rounded-full bg-cybm-mist text-[22px] font-[650] text-cybm-muted"
            >
              {bidderBadge(bidder)}
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <h1 className="text-[clamp(30px,9vw,42px)] leading-[1.12] font-[650] tracking-[-0.02em] wrap-anywhere">
                {name}
              </h1>
              <p className="text-[17px] leading-6 text-cybm-muted">
                {since(profile)}
              </p>
            </div>
          </div>
          {wins.length > 0 && (
            <p className="flex items-end gap-3.5">
              <strong className="text-[60px] leading-14 font-bold tracking-[-0.03em]">
                {wins.length}
              </strong>{" "}
              <span className="w-min text-[17px] leading-6 text-cybm-muted">
                {wins.length === 1 ? "pieza ganada" : "piezas ganadas"}
              </span>
            </p>
          )}
        </div>

        <div className="flex gap-6 max-[900px]:flex-col max-[900px]:gap-8">
          <div className="flex min-w-0 flex-[4] flex-col max-[900px]:flex-none">
            {wins.length > 0 ? (
              <Shelf
                wins={wins}
                pieces={pieces}
                wonAgainstYou={wonAgainstYou}
              />
            ) : (
              <EmptyShelf>{emptyShelfText(lostBids.length, leads)}</EmptyShelf>
            )}
          </div>
          {/* Mientras carga se aparta su lugar. Sin subasta, la repisa ocupa todo. */}
          {(live || auction.status === "loading") && (
            <div className="min-h-[548px] min-w-0 flex-[1.5] max-[900px]:-order-1 max-[900px]:flex-none">
              {live && (
                <LiveSlot
                  auction={auction}
                  lot={currentId}
                  piece={pieces[currentId]}
                  profileId={bidder.id}
                />
              )}
            </div>
          )}
        </div>
      </section>

      {crossings.length > 0 && (
        <HeadToHead name={name} crossings={crossings} pieces={pieces} />
      )}
      {lostBids.length > 0 && <BidLog bids={lostBids} pieces={pieces} />}
      {habits.length > 0 && <Habits name={name} habits={habits} />}
      {wins.length + lostBids.length === 0 && (
        <OtherCollections
          collections={otherCollections(signedIn)}
          pieces={pieces}
        />
      )}

      {signedIn && bidder.id !== BIDDER_NUMBER && (
        <p className="-mt-10 leading-[25px] text-cybm-muted">
          Los demás también pueden ver tus piezas y cómo pujas.{" "}
          <a
            href={bidderHref(BIDDER_NUMBER)}
            className="inline-block py-2.5 font-semibold text-cybm-ink underline underline-offset-4 hover:text-cybm-muted"
          >
            Ver mi perfil público
          </a>
        </p>
      )}
    </>
  );
}
