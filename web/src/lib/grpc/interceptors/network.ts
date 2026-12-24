import { Code, ConnectError, type Interceptor } from "@connectrpc/connect";

import { siteResponds } from "@/lib/connection";
import { OfflineError, isNetworkFailure } from "@/lib/grpc/errors";

/**
 * Sin respuesta, averigua si falta internet o si el backend está apagado: lo
 * que se le dice a la persona es distinto.
 */
export const networkInterceptor: Interceptor = (next) => async (req) => {
  try {
    return await next(req);
  } catch (error) {
    if (typeof window === "undefined" || !isNetworkFailure(error)) throw error;
    if (await siteResponds()) {
      throw new ConnectError("backend unreachable", Code.Unavailable);
    }
    throw new ConnectError(
      "offline",
      Code.Unavailable,
      undefined,
      undefined,
      new OfflineError(),
    );
  }
};
