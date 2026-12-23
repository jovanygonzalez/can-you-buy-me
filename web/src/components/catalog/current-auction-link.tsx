import { ChevronRight } from "lucide-react";

import { AuctionStatus } from "@/components/catalog/auction-status";
import { useCurrentAuction } from "@/lib/use-current-auction";

interface CurrentAuctionLinkProps {
  href: string;
  title: string;
  photo: string;
}

/** Acceso compacto a la subasta actual desde el resto del catálogo. */
export default function CurrentAuctionLink({
  href,
  title,
  photo,
}: CurrentAuctionLinkProps) {
  const auction = useCurrentAuction();
  if (auction.status === "loading") return <div className="h-[72px]" />;
  if (auction.status !== "live" && auction.status !== "upcoming") return null;

  return (
    <a
      href={href}
      className="group/link flex items-center gap-4 rounded-cybm outline-offset-4 focus-visible:outline-3 focus-visible:outline-cybm-ink"
    >
      <span className="size-[72px] shrink-0 rounded-cybm bg-cybm-mist p-1.5">
        <img src={photo} alt="" className="size-full object-contain" />
      </span>
      <span className="flex min-w-0 flex-col text-[15px] leading-[21px]">
        <AuctionStatus auction={auction} />
        <span className="text-lg leading-6 font-semibold underline-offset-4 group-hover/link:underline">
          {title}
        </span>
      </span>
      <ChevronRight
        role="img"
        aria-label={
          auction.status === "live" ? "Entrar a la subasta" : "Ver la pieza"
        }
        className="size-6 shrink-0"
        strokeWidth={1.7}
      />
    </a>
  );
}
