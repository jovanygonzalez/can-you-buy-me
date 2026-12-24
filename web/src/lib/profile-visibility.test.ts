import { create } from "@bufbuild/protobuf";
import { Code, ConnectError } from "@connectrpc/connect";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { clearSession } from "@/lib/auth";
import { accountClient } from "@/lib/grpc";
import { AccountSchema } from "@/lib/grpc/gen/v1/account_pb";
import { useProfileVisibility } from "@/lib/profile-visibility";
import { signIn } from "@/lib/testing/live";

vi.mock("@/lib/grpc", () => ({
  accountClient: { getAccount: vi.fn(), setProfileVisibility: vi.fn() },
}));

const getAccount = vi.mocked(accountClient.getAccount);
const setVisibility = vi.mocked(accountClient.setProfileVisibility);
const account = (isProfilePrivate: boolean) =>
  create(AccountSchema, { isProfilePrivate });

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  signIn(1);
});
afterEach(() => {
  cleanup();
  clearSession();
});

async function loaded(isPrivate: boolean) {
  getAccount.mockResolvedValueOnce(account(isPrivate));
  const { result } = renderHook(() => useProfileVisibility());
  await waitFor(() => expect(result.current.isPrivate).toBe(isPrivate));
  return result;
}

it("guarda al elegir y no manda dos cambios a la vez", async () => {
  const result = await loaded(false);
  setVisibility.mockResolvedValueOnce(account(true));
  await act(() =>
    Promise.all([result.current.choose(true), result.current.choose(true)]),
  );
  expect(setVisibility).toHaveBeenCalledExactlyOnceWith({ isPrivate: true });
  expect(result.current).toMatchObject({
    isPrivate: true,
    saving: { status: "saved" },
  });
});

it("si no se pudo guardar, vuelve a lo que había y deja reintentar", async () => {
  const result = await loaded(false);
  setVisibility.mockRejectedValueOnce(new ConnectError("", Code.Internal));
  await act(() => result.current.choose(true));
  expect(result.current.isPrivate).toBe(false);
  expect(result.current.saving.status).toBe("failed");

  setVisibility.mockResolvedValueOnce(account(true));
  await act(() => result.current.choose(true));
  expect(result.current.isPrivate).toBe(true);
});

it("no supone que es público si no se pudo leer", async () => {
  getAccount.mockRejectedValueOnce(new ConnectError("", Code.Internal));
  const { result } = renderHook(() => useProfileVisibility());
  await waitFor(() => expect(result.current.failed).toBe(true));
  expect(result.current.isPrivate).toBeNull();

  getAccount.mockResolvedValueOnce(account(true));
  act(() => result.current.retry());
  await waitFor(() => expect(result.current.isPrivate).toBe(true));
  expect(result.current.failed).toBe(false);
});
