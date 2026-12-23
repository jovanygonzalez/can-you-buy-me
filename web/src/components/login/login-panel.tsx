import { useEffect, useState } from "react";

import { AccessLayout, type AccessPhoto } from "@/components/login/access-layout";
import { ProviderButton } from "@/components/login/provider-button";
import { formatPrice } from "@/lib/format";
import { markets, type Country } from "@/lib/market";
import {
  getAlias,
  resetSession,
  signIn,
  type Provider,
} from "@/lib/mock/session";
import { aliasPath, readNext, readPendingBid } from "@/lib/next-path";
import { readParam } from "@/lib/url-param";
import { cn } from "@/lib/utils";

export interface LoginPiece {
  /** Ruta de la pieza: /drops/7. */
  path: string;
  country: Country;
  name: string;
  detail?: string;
  photo: AccessPhoto;
}

interface LoginPanelProps {
  /** Piezas en subasta; la primera ilustra la entrada normal. */
  pieces: [LoginPiece, ...LoginPiece[]];
}

/**
 * Isla de /login. Se monta con client:only porque el contenido depende de la
 * URL: quien viene de pujar ve su monto y su pieza.
 */
export default function LoginPanel({ pieces }: LoginPanelProps) {
  const [next] = useState(readNext);
  const amount = readPendingBid(next.search);
  const path = next.pathname.replace(/\/$/, "");
  const bidPiece = amount
    ? pieces.find((piece) => piece.path === path)
    : undefined;
  const piece = bidPiece ?? pieces[0];

  useEffect(() => {
    const session = readParam("sesion", ["actual", "cerrada"], "actual");
    if (session === "cerrada") resetSession();
  }, []);

  function enter(provider: Provider) {
    signIn(provider);
    // replace: "atrás" regresa a la pieza, no al login.
    window.location.replace(getAlias() === null ? aliasPath(next) : next.href);
  }

  return (
    <AccessLayout
      phonePhoto={bidPiece?.photo}
      aside={
        <div className="flex flex-1 flex-col gap-6 p-8">
          <div className="flex flex-1 items-center justify-center">
            <img
              src={piece.photo.src}
              alt={piece.photo.alt}
              className="h-auto max-h-[65vh] w-full max-w-[440px] object-contain"
            />
          </div>
          <div className="flex flex-col gap-1">
            <p className="text-lg leading-6 font-semibold">{piece.name}</p>
            {piece.detail && (
              <p className="text-[15px] leading-[21px] text-cybm-muted">
                {piece.detail}
              </p>
            )}
          </div>
        </div>
      }
    >
      <div
        className={cn(
          "flex flex-1 flex-col gap-12",
          bidPiece &&
            "max-[900px]:flex-none max-[900px]:gap-6 max-[900px]:rounded-t-cybm-media max-[900px]:bg-cybm-surface max-[900px]:px-6 max-[900px]:pt-8 max-[900px]:pb-7",
        )}
      >
        <div
          className={cn(
            "m-auto flex w-full max-w-[340px] flex-col gap-7",
            bidPiece && "max-[900px]:gap-6",
          )}
        >
          <div className="flex flex-col gap-3">
            <h1
              className={cn(
                "text-[42px] leading-[47px] font-[650] tracking-[-0.02em] text-balance",
                bidPiece && "max-[900px]:text-[29px] max-[900px]:leading-[33px]",
              )}
            >
              {bidPiece && amount
                ? `Entra para pujar ${formatPrice(amount, markets[bidPiece.country])}`
                : "Entra a tu cuenta"}
            </h1>
            <p className="text-[17px] leading-6 text-cybm-muted">
              {bidPiece
                ? "Después vuelves a esta pieza. Solo se cobra a tu tarjeta si ganas."
                : "Si es tu primera vez, la creamos al entrar. Sin contraseñas."}
            </p>
          </div>
          <div className="flex flex-col gap-3">
            <ProviderButton provider="google" onClick={() => enter("google")} />
            <ProviderButton provider="apple" onClick={() => enter("apple")} />
          </div>
        </div>
        {/* Esas páginas todavía no existen; igual que en el pie. */}
        <p className="mx-auto w-full max-w-[340px] text-sm leading-5 text-cybm-muted [&_a]:text-cybm-ink [&_a]:underline [&_a:hover]:text-cybm-muted">
          Al continuar aceptas los <a href="#">Términos</a> y la{" "}
          <a href="#">Política de privacidad</a>.
        </p>
      </div>
    </AccessLayout>
  );
}
