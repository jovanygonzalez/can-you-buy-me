/**
 * Lo que la web entiende de un error del backend. Es el único lugar que lee
 * códigos gRPC y ErrorDetail; los demás módulos usan `kind` y `reason`. El
 * estándar está en docs/ERROR_HANDLING.md.
 */
import { Code, ConnectError } from "@connectrpc/connect";

import {
  ErrorDetailSchema,
  ErrorReason,
  type FieldError,
} from "@/lib/grpc/gen/v1/errors_pb";

export { ErrorReason };

export type FailureKind =
  /** La sesión venció o no es válida. */
  | "session"
  /** La cuenta ya no existe o está desactivada. */
  | "removed"
  | "notFound"
  | "invalid"
  | "conflict"
  /** No se pudo entrar con esa cuenta. */
  | "denied"
  | "offline"
  | "timeout"
  /** Falla nuestra. */
  | "server";

export interface AppError {
  kind: FailureKind;
  /** UNSPECIFIED si el error no trae detalle. */
  reason: ErrorReason;
  /** Solo con `invalid`. */
  fields: FieldError[];
  /** Para buscarlo en el log del servidor; "" si no llegó a responder. */
  requestId: string;
}

/** Causa que pone el interceptor cuando no hay salida a internet. */
export class OfflineError extends Error {}

/** `fetch` no obtuvo respuesta: sin internet, backend apagado o CORS. */
export function isNetworkFailure(error: unknown): boolean {
  const cause = error instanceof ConnectError ? error.cause : error;
  return cause instanceof TypeError;
}

/** False si falló otra cosa, como el script de un proveedor. */
export const isRpcError = (error: unknown) => error instanceof ConnectError;

function kindOf({ code, cause }: ConnectError, reason: ErrorReason) {
  if (cause instanceof OfflineError) return "offline";
  switch (code) {
    case Code.Unauthenticated:
      if (reason === ErrorReason.ACCOUNT_REMOVED) return "removed";
      return reason === ErrorReason.LOGIN_REJECTED ? "denied" : "session";
    case Code.PermissionDenied:
      return "denied";
    case Code.InvalidArgument:
      return "invalid";
    case Code.NotFound:
      return "notFound";
    case Code.AlreadyExists:
    case Code.FailedPrecondition:
      return "conflict";
    case Code.DeadlineExceeded:
    case Code.Canceled:
      return "timeout";
    default:
      return "server";
  }
}

export function toAppError(error: unknown): AppError {
  const rpcError = ConnectError.from(error);
  const detail = rpcError.findDetails(ErrorDetailSchema)[0];
  const reason = detail?.reason ?? ErrorReason.UNSPECIFIED;
  return {
    kind: kindOf(rpcError, reason),
    reason,
    fields: detail?.fields ?? [],
    requestId: detail?.requestId ?? "",
  };
}

/** Para la consola: el `requestId` permite buscarlo en el log del servidor. */
export function logError(action: string, error: unknown) {
  const { requestId } = toAppError(error);
  console.warn(`${action}:`, error, ...(requestId ? [{ requestId }] : []));
}
