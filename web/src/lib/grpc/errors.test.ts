import { Code, ConnectError, type Interceptor } from "@connectrpc/connect";
import { afterEach, expect, it, vi } from "vitest";

import {
  clearSession,
  getSessionEnd,
  isAuthenticated,
  setSession,
} from "@/lib/auth";
import { ErrorReason, toAppError } from "@/lib/grpc/errors";
import { ErrorDetailSchema, FieldProblem } from "@/lib/grpc/gen/v1/errors_pb";
import { authInterceptor } from "@/lib/grpc/interceptors/auth";
import { networkInterceptor } from "@/lib/grpc/interceptors/network";
import { fakeToken } from "@/lib/testing/live";

afterEach(() => {
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

const rpcError = (code: Code, reason: ErrorReason) =>
  new ConnectError("dev message", code, undefined, [
    { desc: ErrorDetailSchema, value: { reason, requestId: "r1" } },
  ]);

/** Lo que recibe quien llama cuando el servidor falla con `error`. */
async function through(interceptor: Interceptor, error: unknown) {
  const send = interceptor(() => Promise.reject(error));
  const request = { header: new Headers() } as Parameters<typeof send>[0];
  return send(request).then(
    () => null,
    (reason: unknown) => reason,
  );
}

it.each([
  [Code.Unauthenticated, ErrorReason.SESSION_INVALID, "session"],
  [Code.Unauthenticated, ErrorReason.ACCOUNT_REMOVED, "removed"],
  [Code.Unauthenticated, ErrorReason.LOGIN_REJECTED, "denied"],
  [Code.PermissionDenied, ErrorReason.ACCOUNT_DISABLED, "denied"],
  [Code.NotFound, ErrorReason.BIDDER_NOT_FOUND, "notFound"],
  [Code.AlreadyExists, ErrorReason.ALIAS_TAKEN, "conflict"],
  [Code.FailedPrecondition, ErrorReason.PURCHASE_SHIPPED, "conflict"],
  [Code.Unavailable, ErrorReason.DATABASE_UNAVAILABLE, "server"],
  [Code.Internal, ErrorReason.INTERNAL, "server"],
])("código %s con motivo %s: %s", (code, reason, kind) => {
  const error = toAppError(rpcError(code, reason));
  expect(error).toMatchObject({ kind, reason, requestId: "r1" });
});

it("sin detalle decide por el código", () => {
  const kind = (code: Code) => toAppError(new ConnectError("", code)).kind;
  expect(kind(Code.Unauthenticated)).toBe("session");
  expect(kind(Code.DeadlineExceeded)).toBe("timeout");
  expect(toAppError(new Error("x")).kind).toBe("server");
});

it("trae los campos rechazados", () => {
  const error = new ConnectError("", Code.InvalidArgument, undefined, [
    {
      desc: ErrorDetailSchema,
      value: {
        reason: ErrorReason.INVALID_FIELDS,
        fields: [{ field: "address.phone", problem: FieldProblem.INVALID }],
      },
    },
  ]);
  expect(toAppError(error).fields[0].field).toBe("address.phone");
});

it.each([
  ["el sitio responde", () => Promise.resolve(new Response()), "server"],
  ["nada responde", () => Promise.reject(new TypeError()), "offline"],
])("sin respuesta del backend y %s: %s", async (_, fetch, kind) => {
  vi.stubGlobal("fetch", fetch);
  const failed = await through(
    networkInterceptor,
    new TypeError("Failed to fetch"),
  );
  expect(toAppError(failed).kind).toBe(kind);
});

it.each([
  [ErrorReason.SESSION_INVALID, "expired"],
  [ErrorReason.ACCOUNT_REMOVED, "removed"],
])("motivo %s: termina la sesión y recuerda %s", async (reason, end) => {
  setSession(fakeToken(7), "google");
  await through(authInterceptor, rpcError(Code.Unauthenticated, reason));
  expect(isAuthenticated()).toBe(false);
  expect(getSessionEnd()).toBe(end);
});

it("un id_token rechazado no toca la sesión", async () => {
  setSession(fakeToken(7), "google");
  await through(
    authInterceptor,
    rpcError(Code.Unauthenticated, ErrorReason.LOGIN_REJECTED),
  );
  expect(isAuthenticated()).toBe(true);
});

it("distingue vencer, cerrar sesión y nunca haber entrado", async () => {
  const rejected = rpcError(Code.Unauthenticated, ErrorReason.SESSION_INVALID);
  await through(authInterceptor, rejected);
  expect(getSessionEnd()).toBeNull();
  setSession(fakeToken(7, -1), "google");
  expect(getSessionEnd()).toBe("expired");
  clearSession();
  await through(authInterceptor, rejected);
  expect(getSessionEnd()).toBe("signedOut");
  setSession(fakeToken(7), "google");
  expect(getSessionEnd()).toBeNull();
});
