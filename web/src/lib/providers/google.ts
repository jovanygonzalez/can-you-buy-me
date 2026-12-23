import { loadScript } from "@/lib/load-script";

/**
 * Google Identity Services. Google dibuja su propio botón: su librería no
 * entrega el id_token desde uno nuestro.
 */

// Solo los tipos que usamos, para no depender de @types/google.accounts.
interface GoogleIdApi {
  initialize(config: {
    client_id: string;
    callback: (response: { credential: string }) => void;
  }): void;
  renderButton(
    parent: HTMLElement,
    options: {
      theme: "outline";
      size: "large";
      shape: "pill";
      text: "continue_with";
      logo_alignment: "center";
      locale: string;
      width: number;
    },
  ): void;
}
declare global {
  interface Window {
    google?: { accounts: { id: GoogleIdApi } };
  }
}

const SCRIPT = "https://accounts.google.com/gsi/client";

/** Ancho máximo que acepta el botón de Google. */
const MAX_WIDTH = 400;

export const googleClientId: string | undefined =
  import.meta.env.PUBLIC_GOOGLE_CLIENT_ID || undefined;

/** Dibuja el botón en `parent`; `onToken` recibe el id_token al entrar. */
export async function renderGoogleButton(
  parent: HTMLElement,
  onToken: (idToken: string) => void,
): Promise<void> {
  if (!googleClientId) throw new Error("PUBLIC_GOOGLE_CLIENT_ID is not set");
  await loadScript(SCRIPT);
  const api = window.google?.accounts.id;
  if (!api) throw new Error("Google Identity Services is not available");
  api.initialize({
    client_id: googleClientId,
    callback: ({ credential }) => onToken(credential),
  });
  api.renderButton(parent, {
    theme: "outline",
    size: "large",
    shape: "pill",
    text: "continue_with",
    logo_alignment: "center",
    locale: "es-419",
    width: Math.min(parent.clientWidth, MAX_WIDTH),
  });
}
