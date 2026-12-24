import type { Messages } from "@/lib/messages";

/** Cómo se conoce en público a quien puja. */
export interface Bidder {
  /** Número de postor: el id de la cuenta. */
  id: number;
  /** "" = puja con su número. */
  alias: string;
}

/** Su alias o, si no tiene, "Postor 52". */
export function bidderName({ id, alias }: Bidder, t: Messages): string {
  return alias || t.bid.bidder(id);
}

/** Lo que va en el círculo: la inicial del alias o el número. */
export function bidderBadge({ id, alias }: Bidder): string {
  return alias ? alias.charAt(0).toUpperCase() : String(id);
}

/** Su perfil público. */
export const bidderHref = (id: number) => `/postor?id=${id}`;
