import { useEffect, useState, useSyncExternalStore } from "react";

import {
  getSessionEnd,
  getUserId,
  isAuthenticated,
  subscribeSession,
  type SessionEnd,
} from "@/lib/auth";
import { loginPath } from "@/lib/next-path";

/** "unknown": en el HTML estático y al hidratar todavía no se puede saber. */
export type SessionStatus = "unknown" | "out" | "in";

const readStatus = (): SessionStatus => (isAuthenticated() ? "in" : "out");

/** Estado de la sesión, al día aunque cambie en otra isla o en otra pestaña. */
export function useSession(): SessionStatus {
  return useSyncExternalStore(subscribeSession, readStatus, () => "unknown");
}

/** Id de la cuenta; null sin sesión. */
export function useUserId(): number | null {
  return useSyncExternalStore(subscribeSession, getUserId, () => null);
}

/** La sesión terminó sin que la persona la cerrara: hay que explicarlo. */
export type LostSession = Exclude<SessionEnd, "signedOut">;

const readLost = (): LostSession | null => {
  const end = getSessionEnd();
  return end === "signedOut" ? null : end;
};

export function useLostSession(): LostSession | null {
  return useSyncExternalStore(subscribeSession, readLost, () => null);
}

/**
 * Para páginas privadas. Si la sesión venció o la cuenta ya no existe, devuelve
 * eso para mostrar <SessionEnded>. Sin sesión lleva a entrar y regresa aquí; si
 * la persona la cierra estando en la página, lleva al inicio. Mientras redirige
 * devuelve null. Solo en islas client:only.
 */
export function useRequireSession(): "in" | LostSession | null {
  const signedIn = useSession() === "in";
  const lost = useLostSession();
  const [arrivedSignedIn] = useState(signedIn);

  useEffect(() => {
    if (signedIn || lost) return;
    window.location.replace(
      arrivedSignedIn ? "/" : loginPath(new URL(window.location.href)),
    );
  }, [signedIn, lost, arrivedSignedIn]);

  return signedIn ? "in" : lost;
}
