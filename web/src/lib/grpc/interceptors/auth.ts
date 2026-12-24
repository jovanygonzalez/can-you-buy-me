import type { Interceptor } from "@connectrpc/connect";

import { endSession, getSessionEnd, getToken } from "@/lib/auth";
import { toAppError } from "@/lib/grpc/errors";

/**
 * Adjunta el JWT como `Authorization: Bearer <token>` a cada request
 * gRPC-Web saliente, si hay sesión activa.
 *
 * Es transparente: las RPCs públicas (p.ej. HealthService) simplemente
 * viajan sin header cuando no hay token. El backend decide qué métodos
 * exigen autenticación vía su interceptor de servidor.
 *
 * Si el backend rechaza el token, la sesión se borra: de lo contrario el
 * navegador la seguiría dando por buena y no dejaría volver a entrar.
 */
export const authInterceptor: Interceptor = (next) => async (req) => {
  const token = getToken();
  if (token) req.header.set("Authorization", `Bearer ${token}`);
  try {
    return await next(req);
  } catch (error) {
    const { kind } = toAppError(error);
    if (kind !== "session" && kind !== "removed") throw error;
    // Sin token solo importa si el guardado venció con la página abierta.
    const wasSignedIn = token !== null || getSessionEnd() === "expired";
    // Mientras respondía pudo entrar con otra cuenta: esa sesión no se toca.
    if (wasSignedIn && getToken() === token) {
      endSession(kind === "removed" ? "removed" : "expired");
    }
    throw error;
  }
};
