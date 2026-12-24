import { ErrorScreen } from "@/components/errors/error-screen";
import { loginPath } from "@/lib/next-path";
import type { LostSession } from "@/lib/use-session";

interface SessionEndedProps {
  lost: LostSession;
  /** A dónde regresar después de entrar; por defecto, esta página. */
  next?: URL;
}

/** La sesión terminó sola. Reemplaza el `<main>` de una página privada. */
export function SessionEnded({ lost, next }: SessionEndedProps) {
  return (
    <ErrorScreen
      kind={lost === "removed" ? "accountRemoved" : "sessionExpired"}
      loginHref={loginPath(next ?? new URL(window.location.href))}
    />
  );
}
