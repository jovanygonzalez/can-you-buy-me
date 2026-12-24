import { Code, ConnectError, type Interceptor } from "@connectrpc/connect";

import { clearSession, getToken } from "@/lib/auth";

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
  if (!token) return next(req);

  req.header.set("Authorization", `Bearer ${token}`);
  try {
    return await next(req);
  } catch (error) {
    const rejected = ConnectError.from(error).code === Code.Unauthenticated;
    // Mientras respondía pudo entrar con otra cuenta: esa sesión no se toca.
    if (rejected && getToken() === token) clearSession();
    throw error;
  }
};
