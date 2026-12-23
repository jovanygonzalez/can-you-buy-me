/**
 * Ida y vuelta al inicio de sesión: a dónde se regresa después de entrar
 * (`next`) y con qué puja lista (`pujar`). Solo se usa en el navegador.
 */

const DEFAULT_NEXT = "/account";

const BID_PARAM = "pujar";

/** Monto máximo que se puede escribir en el campo libre. */
export const MAX_BID_DIGITS = 7;

/**
 * Destino pedido en la URL. Solo se acepta una ruta de este sitio: con otra
 * cosa, un enlace ajeno podría usar nuestro login para llevar a otro lado.
 */
export function readNext(): URL {
  const { origin, search } = window.location;
  const fallback = new URL(DEFAULT_NEXT, origin);
  const next = new URLSearchParams(search).get("next");
  if (!next?.startsWith("/")) return fallback;
  try {
    // "//otro.com" y "/\otro.com" también empiezan con "/", pero cambian de origen.
    const url = new URL(next, origin);
    return url.origin === origin ? url : fallback;
  } catch {
    return fallback;
  }
}

export const loginPath = (next: URL) => withNext("/login", next);
export const aliasPath = (next: URL) => withNext("/login/alias", next);

function withNext(path: string, next: URL): string {
  const params = new URLSearchParams({ next: next.pathname + next.search });
  return `${path}?${params}`;
}

/** Esta misma página, con el monto que la persona quería pujar. */
export function bidReturnUrl(
  amount: number,
  extra: Record<string, string> = {},
): URL {
  const { origin, pathname, search } = window.location;
  const url = new URL(pathname + search, origin);
  url.searchParams.set(BID_PARAM, String(amount));
  for (const [name, value] of Object.entries(extra)) {
    url.searchParams.set(name, value);
  }
  return url;
}

/** Monto que quedó pendiente al ir a entrar, o null. */
export function readPendingBid(search: string): number | null {
  const value = new URLSearchParams(search).get(BID_PARAM) ?? "";
  if (!/^\d+$/.test(value) || value.length > MAX_BID_DIGITS) return null;
  return Number(value) || null;
}
