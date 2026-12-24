import { useEffect, useState, useSyncExternalStore } from "react";

import {
  getUserId,
  isAuthenticated,
  subscribeSession,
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

/**
 * Para páginas privadas: sin sesión lleva a entrar y regresa aquí; si se
 * cierra estando en la página, lleva al inicio. Solo en islas client:only.
 */
export function useRequireSession(): boolean {
  const signedIn = useSession() === "in";
  const [arrivedSignedIn] = useState(signedIn);

  useEffect(() => {
    if (signedIn) return;
    window.location.replace(
      arrivedSignedIn ? "/" : loginPath(new URL(window.location.href)),
    );
  }, [signedIn, arrivedSignedIn]);

  return signedIn;
}
