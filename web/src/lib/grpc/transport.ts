import { createGrpcWebTransport } from "@connectrpc/connect-web";

import { authInterceptor } from "./interceptors/auth";
import { networkInterceptor } from "./interceptors/network";

/**
 * Endpoint HTTP del backend que sirve gRPC-Web (api/internal/grpc/server.go,
 * StartHTTPServer en :8070). Configurable por entorno con PUBLIC_GRPC_BASE_URL
 * — debe llevar prefijo PUBLIC_ para que Astro lo exponga al cliente.
 */
const baseUrl =
  (import.meta.env.PUBLIC_GRPC_BASE_URL as string | undefined) ??
  "http://localhost:8070";

/** Toda llamada termina: sin esto, una red mala deja la pantalla esperando. */
const TIMEOUT_MS = 8000;

/**
 * Transport único compartido por todos los clientes gRPC-Web.
 * Aquí se enchufan los interceptores transversales (JWT, red y a futuro:
 * retries, telemetría).
 */
export const transport = createGrpcWebTransport({
  baseUrl,
  defaultTimeoutMs: TIMEOUT_MS,
  interceptors: [authInterceptor, networkInterceptor],
});
