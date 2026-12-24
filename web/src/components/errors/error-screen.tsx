import type { ReactNode } from "react";

import { ErrorArt, type ErrorKind } from "@/components/errors/error-art";
import { useMarket } from "@/components/market-context";
import { buttonVariants } from "@/components/ui/button";
import { supportHref, SUPPORT_EMAIL } from "@/lib/contact";
import { marketPath } from "@/lib/market";
import { cn } from "@/lib/utils";

interface ErrorScreenProps {
  kind: ErrorKind;
  /** Para "Intentar de nuevo" (`offline` y `serverError`). */
  onRetry?: () => void;
  /** Para "Entrar" (`sessionExpired` y `accountRemoved`). */
  loginHref?: string;
}

const PRIMARY = cn(buttonVariants({ size: "xl" }), "cursor-pointer px-6");
const SECONDARY = cn(
  buttonVariants({ variant: "outline", size: "xl" }),
  "px-6",
);

const KEPT_BIDS = "Las pujas que ya hiciste siguen contando.";

function Support({ lead }: { lead: string }) {
  return (
    <>
      {lead}{" "}
      <a href={supportHref()} className="text-cybm-ink underline">
        {SUPPORT_EMAIL}
      </a>
    </>
  );
}

function content(
  kind: ErrorKind,
  { onRetry, loginHref }: Omit<ErrorScreenProps, "kind">,
  { country, t }: ReturnType<typeof useMarket>,
): { title: string; body: string; actions: ReactNode; note?: ReactNode } {
  const retry = (
    <button type="button" onClick={onRetry} className={PRIMARY}>
      Intentar de nuevo
    </button>
  );
  const signIn = (
    <>
      <a href={loginHref} className={PRIMARY}>
        Entrar
      </a>
      <a href="/drops" className={SECONDARY}>
        Ver subastas
      </a>
    </>
  );

  switch (kind) {
    case "notFound":
      return {
        title: t.notFound.title,
        body: t.notFound.body,
        actions: (
          <>
            <a href={marketPath(country, "/drops")} className={PRIMARY}>
              {t.notFound.auctions}
            </a>
            <a href="/" className={SECONDARY}>
              {t.notFound.home}
            </a>
          </>
        ),
      };
    case "accountRemoved":
      return {
        title: "Esta cuenta ya no existe",
        body: "Cerramos la sesión en este dispositivo. Puedes seguir viendo las subastas; para pujar, entra con otra cuenta.",
        actions: signIn,
        note: <Support lead="Si no pediste borrarla, escríbenos a" />,
      };
    case "sessionExpired":
      return {
        title: "Tu sesión terminó",
        body: "Por seguridad dura un día. Entra de nuevo y regresas a la página donde estabas.",
        actions: signIn,
        note: KEPT_BIDS,
      };
    case "offline":
      return {
        title: "No tienes conexión",
        body: "Revisa tu internet. Cuando vuelva, esta página se carga sola.",
        actions: retry,
        note: KEPT_BIDS,
      };
    case "serverError":
      return {
        title: "Algo falló de nuestro lado",
        body: "No es tu conexión ni tu cuenta. Espera un momento e inténtalo de nuevo.",
        actions: retry,
        note: <Support lead="Si sigue igual, escríbenos a" />,
      };
  }
}

/** El `<main>` de una pantalla de error; va entre el encabezado y el pie. */
export function ErrorScreen({
  kind,
  onRetry,
  loginHref = "/login",
}: ErrorScreenProps) {
  const { title, body, actions, note } = content(
    kind,
    { onRetry, loginHref },
    useMarket(),
  );

  // En pantallas angostas la ilustración queda arriba del texto.
  return (
    <main className="mx-auto flex w-full max-w-[1240px] flex-[1_0_auto] flex-wrap-reverse content-center items-center gap-x-12 gap-y-8 px-8 pt-14 pb-20 max-[740px]:px-4 max-[740px]:pt-6 max-[740px]:pb-14">
      <div className="flex min-w-0 flex-[1_1_320px] flex-col items-start gap-7">
        <div className="flex flex-col gap-3">
          <h1 className="text-[clamp(32px,2.2vw+14px,42px)] leading-[1.12] font-[650] tracking-[-0.02em] text-balance">
            {title}
          </h1>
          <p className="max-w-[460px] text-[17px] leading-[25px] text-pretty text-cybm-muted">
            {body}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">{actions}</div>
        {note && (
          <p className="text-[15px] leading-[21px] text-cybm-muted">{note}</p>
        )}
      </div>
      <div className="max-w-[620px] min-w-0 flex-[1_1_340px] overflow-hidden rounded-cybm-media bg-cybm-mist">
        <ErrorArt kind={kind} />
      </div>
    </main>
  );
}
