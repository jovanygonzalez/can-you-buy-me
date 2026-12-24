import { useEffect, useState } from "react";

import {
  AccessLayout,
  type AccessPhoto,
} from "@/components/login/access-layout";
import { GoogleButton } from "@/components/login/google-button";
import { InAppNotice } from "@/components/login/in-app-notice";
import { ProviderButton } from "@/components/login/provider-button";
import { isAuthenticated, setSession, type Provider } from "@/lib/auth";
import { SUPPORT_EMAIL } from "@/lib/contact";
import { formatPrice } from "@/lib/format";
import { authClient } from "@/lib/grpc";
import {
  ErrorReason,
  isRpcError,
  logError,
  toAppError,
} from "@/lib/grpc/errors";
import { isInAppBrowser } from "@/lib/in-app-browser";
import { markets, type Country } from "@/lib/market";
import { failureText } from "@/lib/messages";
import { getAlias, resetSession, signIn } from "@/lib/mock/session";
import { aliasPath, readNext, readPendingBid } from "@/lib/next-path";
import {
  appleClientId,
  prepareApple,
  signInWithApple,
} from "@/lib/providers/apple";
import { googleClientId } from "@/lib/providers/google";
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

// Sin Client ID, en desarrollo se entra con la sesión simulada y en producción
// el proveedor no aparece.
const showGoogle = Boolean(googleClientId) || import.meta.env.DEV;
const showApple = Boolean(appleClientId) || import.meta.env.DEV;

function messageFor(error: unknown): string {
  const { kind, reason } = toAppError(error);
  switch (reason) {
    case ErrorReason.EMAIL_NOT_VERIFIED:
      return "Esa cuenta no tiene un correo verificado. Verifícalo o entra con otra.";
    case ErrorReason.ACCOUNT_DISABLED:
      return `Esa cuenta está desactivada. Si crees que es un error, escríbenos a ${SUPPORT_EMAIL}.`;
    case ErrorReason.LOGIN_REJECTED:
      return "No pudimos confirmar tu cuenta. Inténtalo de nuevo.";
    case ErrorReason.PROVIDER_UNAVAILABLE:
      return "El servicio para entrar no responde. Inténtalo de nuevo en un momento.";
    case ErrorReason.PROVIDER_DISABLED:
      return "Esta forma de entrar no está disponible por ahora.";
  }
  // Si falló el script del proveedor, lo más probable es la conexión.
  return `No pudimos completar el acceso. ${failureText(isRpcError(error) ? kind : "offline")}`;
}

/** `?sesion=cerrada` repite la primera entrada; solo en desarrollo. */
function arrivesSignedIn(): boolean {
  const reset =
    import.meta.env.DEV &&
    readParam("sesion", ["actual", "cerrada"], "actual") === "cerrada";
  if (reset) resetSession();
  return isAuthenticated();
}

/**
 * Isla de /login. Quien ya tiene sesión sigue directo a `next`. Se monta con
 * client:only porque el contenido depende de la URL: quien viene de pujar ve su
 * monto y su pieza.
 */
export default function LoginPanel({ pieces }: LoginPanelProps) {
  const [next] = useState(readNext);
  // Solo al llegar: al entrar aquí, una cuenta nueva pasa antes por su alias.
  const [signedIn] = useState(arrivesSignedIn);
  const amount = readPendingBid(next.search);
  const path = next.pathname.replace(/\/$/, "");
  const bidPiece = amount
    ? pieces.find((piece) => piece.path === path)
    : undefined;
  const piece = bidPiece ?? pieces[0];
  const [inApp] = useState(isInAppBrowser);
  const [entering, setEntering] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (signedIn) window.location.replace(next.href);
  }, [signedIn, next]);

  useEffect(() => {
    // Si falla, se reintenta (y se avisa) al tocar el botón.
    if (appleClientId) prepareApple().catch(() => {});
  }, []);

  function fail(reason: unknown) {
    logError("Login", reason);
    setEntering(false);
    setError(messageFor(reason));
  }

  /** Cambia el id_token del proveedor por nuestra sesión. */
  async function exchange(provider: Provider, idToken: string) {
    setError(null);
    setEntering(true);
    try {
      const { jwtToken, isNewUser } = await authClient.loginWithProvider({
        provider,
        idToken,
      });
      setSession(jwtToken, provider);
      leave(isNewUser);
    } catch (reason) {
      fail(reason);
    }
  }

  async function enterWithApple() {
    setError(null);
    try {
      const idToken = await signInWithApple();
      if (idToken) await exchange("apple", idToken);
    } catch (reason) {
      fail(reason);
    }
  }

  function enterMock(provider: Provider) {
    signIn(provider);
    leave(getAlias() === null);
  }

  /** La primera vez se elige el alias. */
  function leave(firstTime: boolean) {
    // replace: "atrás" regresa a la pieza, no al login.
    window.location.replace(firstTime ? aliasPath(next) : next.href);
  }

  if (signedIn) return null;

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
                bidPiece &&
                  "max-[900px]:text-[29px] max-[900px]:leading-[33px]",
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
            {showGoogle &&
              (inApp ? (
                <InAppNotice />
              ) : googleClientId ? (
                <GoogleButton
                  disabled={entering}
                  onToken={(idToken) => void exchange("google", idToken)}
                  onError={fail}
                />
              ) : (
                <ProviderButton
                  provider="google"
                  disabled={entering}
                  onClick={() => enterMock("google")}
                />
              ))}
            {showApple && (
              <ProviderButton
                provider="apple"
                disabled={entering}
                onClick={() =>
                  appleClientId ? void enterWithApple() : enterMock("apple")
                }
              />
            )}
            {!showGoogle && !showApple && (
              <p className="text-[17px] leading-6">
                El acceso no está disponible por ahora. Vuelve a intentarlo más
                tarde.
              </p>
            )}
            <p
              role="status"
              className="text-center text-[15px] leading-[21px] text-cybm-muted empty:hidden"
            >
              {entering && "Entrando…"}
            </p>
            {error && (
              <p
                role="alert"
                className="text-[15px] leading-[21px] text-cybm-danger"
              >
                {error}
              </p>
            )}
          </div>
        </div>
        {/* La página de términos todavía no existe; igual que en el pie. */}
        <p className="mx-auto w-full max-w-[340px] text-sm leading-5 text-cybm-muted [&_a]:text-cybm-ink [&_a]:underline [&_a:hover]:text-cybm-muted">
          Al continuar aceptas los <a href="#">Términos</a> y el{" "}
          <a href="/privacidad">Aviso de privacidad</a>.
        </p>
      </div>
    </AccessLayout>
  );
}
