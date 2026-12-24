import { Lock } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { ErrorBoundary, reloadPage } from "@/components/errors/error-boundary";
import { ErrorScreen } from "@/components/errors/error-screen";
import { BidLog } from "@/components/profile/bid-log";
import { Habits } from "@/components/profile/habits";
import { HeadToHead } from "@/components/profile/head-to-head";
import { LiveSlot } from "@/components/profile/live-slot";
import { OtherCollections } from "@/components/profile/other-collections";
import type { PieceMap } from "@/components/profile/piece-info";
import { EmptyShelf, PrivateShelf, Shelf } from "@/components/profile/shelf";
import { buttonVariants } from "@/components/ui/button";
import { bidderBadge, bidderHref, bidderName } from "@/lib/bidder";
import { useRetryOnReconnect } from "@/lib/connection";
import { messages } from "@/lib/messages";
import { readSample, useSampleAuction } from "@/lib/mock/profiles";
import { BIDDER_NUMBER } from "@/lib/mock/session";
import {
  hasNoHistory,
  readBidderId,
  useCollections,
  useCrossings,
  useProfile,
  type Collection,
  type Crossing,
  type Profile,
} from "@/lib/profile";
import { isSimulated } from "@/lib/url-param";
import {
  useCurrentAuction,
  type CurrentAuctionState,
} from "@/lib/use-current-auction";
import { useSession, useUserId } from "@/lib/use-session";

interface ProfilePanelProps {
  /** Por id. */
  pieces: PieceMap;
  /** La pieza que se subasta ahora. */
  currentId: number;
}

/** "octubre de 2026" */
const monthOf = (date: Date) =>
  `${date.toLocaleDateString("es-MX", { month: "long" })} de ${date.getFullYear()}`;

function since({ joinedAt, firstBidAt, bidder, visibility }: Profile): string {
  if (visibility === "hidden") {
    const label = "Perfil privado";
    return bidder.alias ? `Postor ${bidder.id}. ${label}` : label;
  }
  if (!firstBidAt) return `Llegó en ${monthOf(joinedAt)}`;
  const active = `Puja desde ${monthOf(firstBidAt)}`;
  // Sin alias, su número ya es el título.
  return bidder.alias ? `Postor ${bidder.id}. ${active}` : active;
}

/** Qué decir en la repisa de quien todavía no gana. */
function emptyShelfText(
  { firstBidAt, lostBids }: Profile,
  live: boolean,
  leads: boolean,
): string {
  const closed = lostBids.length;
  if (closed > 0) {
    const count = closed === 1 ? "una subasta" : `${closed} subastas`;
    return `Ha pujado en ${count}${leads ? " y va ganando la que está en vivo" : ""}.`;
  }
  if (leads) return "Va ganando la subasta en vivo.";
  // Ya pujó, pero en ninguna cerrada: solo puede ser en la que sigue abierta.
  if (live && firstBidAt) return "Está pujando en la subasta en vivo.";
  return "Las piezas que gane aparecerán en esta repisa.";
}

/**
 * Isla de /postor: lo que un usuario ve de otro. Se monta con client:only
 * porque depende de `?id=`, de la sesión y de la subasta en vivo. Pone su propio
 * <main>: si el perfil no carga, no queda nada que mostrar. En
 * desarrollo, `?perfil=` muestra perfiles de ejemplo.
 */
export default function ProfilePanel(props: ProfilePanelProps) {
  return (
    <ErrorBoundary
      fallback={<ErrorScreen kind="serverError" onRetry={reloadPage} />}
    >
      {isSimulated("perfil") ? (
        <Main>
          <SampleProfile {...props} />
        </Main>
      ) : (
        <RealProfile {...props} />
      )}
    </ErrorBoundary>
  );
}

function Main({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-[1240px] flex-col gap-[88px] px-[clamp(16px,4vw,32px)] pt-10 pb-20">
      {children}
    </main>
  );
}

function RealProfile(props: ProfilePanelProps) {
  const viewerId = useUserId();
  const [requestedId] = useState(readBidderId);
  // Sin `?id=`, el tuyo.
  const { state, reload } = useProfile(requestedId ?? viewerId);
  const profile = state.status === "ready" ? state.profile : null;
  const crossings = useCrossings(profile);
  const collections = useCollections(profile !== null && hasNoHistory(profile));
  const auction = useCurrentAuction();

  // La pieza que acaba de cerrar pasa a la repisa de quien la ganó.
  const wasLive = useRef(false);
  useEffect(() => {
    if (wasLive.current && auction.status === "closed") reload();
    wasLive.current = auction.status === "live";
  }, [auction.status, reload]);

  useRetryOnReconnect(
    state.status === "failed" && state.kind === "offline",
    reload,
  );

  if (state.status === "loading") {
    return (
      <Main>
        <p
          role="status"
          className="min-h-[660px] text-[17px] leading-[25px] text-cybm-muted"
        >
          Cargando el perfil…
        </p>
      </Main>
    );
  }
  if (state.status === "failed") {
    return (
      <ErrorScreen
        kind={state.kind === "offline" ? "offline" : "serverError"}
        onRetry={reload}
      />
    );
  }
  if (state.status === "missing") {
    return (
      <Main>
        <Notice
          title="No encontramos este perfil"
          action={
            <a href="/drops" className={buttonVariants({ size: "xl" })}>
              Ver las subastas
            </a>
          }
        >
          Revisa que el enlace esté completo.
        </Notice>
      </Main>
    );
  }
  return (
    <Main>
      <ProfileView
        {...props}
        profile={state.profile}
        crossings={crossings}
        collections={collections}
        auction={auction}
        viewerId={viewerId}
      />
    </Main>
  );
}

function SampleProfile(props: ProfilePanelProps) {
  const [sample] = useState(readSample);
  const signedIn = useSession() === "in";
  const auction = useSampleAuction(sample);
  return (
    <ProfileView
      {...props}
      profile={sample.profile}
      crossings={signedIn ? sample.crossings : []}
      collections={sample.collections}
      auction={auction}
      viewerId={signedIn ? BIDDER_NUMBER : null}
    />
  );
}

function Notice({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-4">
      <h1 className="text-[42px] leading-[47px] font-[650] tracking-[-0.02em]">
        {title}
      </h1>
      <p className="leading-[25px] text-cybm-muted">{children}</p>
      {action}
    </div>
  );
}

/** Para el dueño: lo que ve no es lo que ven los demás. */
function PrivateNotice() {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-1 rounded-cybm bg-cybm-mist px-4.5 py-2">
      <p className="flex flex-[1_1_260px] items-center gap-2.5 py-[9px] leading-[22px] font-semibold">
        <Lock
          aria-hidden="true"
          className="size-5 shrink-0"
          strokeWidth={1.7}
        />
        Tu perfil es privado. Solo tú ves esta página completa.
      </p>
      <a
        href="/account"
        className="flex min-h-11 items-center font-semibold underline underline-offset-4 hover:text-cybm-muted"
      >
        Cambiar en Mi cuenta
      </a>
    </div>
  );
}

interface ProfileViewProps extends ProfilePanelProps {
  profile: Profile;
  /** Contra quien mira. */
  crossings: Crossing[];
  /** De otras personas; vacío si no hacen falta. */
  collections: Collection[];
  auction: CurrentAuctionState;
  /** Quien mira; null sin sesión. */
  viewerId: number | null;
}

function ProfileView({
  pieces,
  currentId,
  profile,
  crossings,
  collections,
  auction,
  viewerId,
}: ProfileViewProps) {
  const { bidder, wins, lostBids, habits, visibility } = profile;
  const hidden = visibility === "hidden";
  const name = bidderName(bidder, messages.MX);
  const wonAgainstYou = new Set(
    crossings
      .filter(({ yourBid, theirBid }) => theirBid > yourBid)
      .map(({ pieceId }) => pieceId),
  );
  const currentPiece = pieces[currentId];
  const live = auction.status === "live";
  const leads =
    live &&
    auction.bidder !== null &&
    auction.bidder !== "me" &&
    auction.bidder.id === bidder.id;

  return (
    <>
      <section
        aria-label={`${hidden ? "Perfil" : "Colección"} de ${name}`}
        className="flex flex-col gap-10"
      >
        {visibility === "onlyYou" && <PrivateNotice />}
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
            {hidden ? (
              <PrivateShelf name={name} />
            ) : wins.length > 0 ? (
              <Shelf
                wins={wins}
                pieces={pieces}
                wonAgainstYou={wonAgainstYou}
              />
            ) : (
              <EmptyShelf>{emptyShelfText(profile, live, leads)}</EmptyShelf>
            )}
          </div>
          {/* Mientras carga se aparta su lugar. Sin subasta, la repisa ocupa todo. */}
          {(live || auction.status === "loading") && (
            <div className="min-h-[548px] min-w-0 flex-[1.5] max-[900px]:-order-1 max-[900px]:flex-none">
              {live && currentPiece && (
                <LiveSlot
                  auction={auction}
                  lot={currentId}
                  piece={currentPiece}
                  profileId={bidder.id}
                  shelfHidden={hidden}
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
      <Habits name={name} habits={habits} />
      {collections.length > 0 && (
        <OtherCollections
          collections={collections}
          pieces={pieces}
          viewerId={viewerId}
        />
      )}

      {viewerId !== null && bidder.id !== viewerId && !hidden && (
        <p className="-mt-10 leading-[25px] text-cybm-muted">
          Tú también tienes un perfil.{" "}
          <a
            href={bidderHref(viewerId)}
            className="inline-block py-2.5 font-semibold text-cybm-ink underline underline-offset-4 hover:text-cybm-muted"
          >
            Ver mi perfil
          </a>
        </p>
      )}
    </>
  );
}
