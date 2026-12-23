import { loadScript } from "@/lib/load-script";

/** Sign in with Apple JS, en ventana emergente. */

// Solo los tipos que usamos, para no depender de @types/apple-signin-api.
interface AppleAuthApi {
  init(config: {
    clientId: string;
    scope: string;
    redirectURI: string;
    usePopup: boolean;
  }): void;
  signIn(): Promise<{ authorization: { id_token: string } }>;
}
declare global {
  interface Window {
    AppleID?: { auth: AppleAuthApi };
  }
}

const SCRIPT =
  "https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/es_MX/appleid.auth.js";

/** La persona se arrepintió: no es un error. */
const CANCELLED = ["popup_closed_by_user", "user_cancelled_authorize"];

/** Services ID de Apple Developer (no el App ID). */
export const appleClientId: string | undefined =
  import.meta.env.PUBLIC_APPLE_CLIENT_ID || undefined;

/**
 * Carga el script. Conviene llamarla al mostrar el botón: si la descarga
 * ocurre después del clic, el navegador puede bloquear la ventana.
 */
export async function prepareApple(): Promise<AppleAuthApi> {
  if (!appleClientId) throw new Error("PUBLIC_APPLE_CLIENT_ID is not set");
  await loadScript(SCRIPT);
  const api = window.AppleID?.auth;
  if (!api) throw new Error("Sign in with Apple is not available");
  return api;
}

/** Abre la ventana de Apple. Devuelve el id_token, o null si se canceló. */
export async function signInWithApple(): Promise<string | null> {
  const api = await prepareApple();
  api.init({
    clientId: appleClientId!,
    scope: "email",
    // Debe estar registrada tal cual en el Services ID.
    redirectURI: `${window.location.origin}/login`,
    usePopup: true,
  });
  try {
    const { authorization } = await api.signIn();
    return authorization.id_token;
  } catch (error) {
    const reason = (error as { error?: string } | null)?.error;
    if (reason && CANCELLED.includes(reason)) return null;
    throw error;
  }
}
