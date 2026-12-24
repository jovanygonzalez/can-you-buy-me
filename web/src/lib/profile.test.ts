import { create, type MessageInitShape } from "@bufbuild/protobuf";
import { Code, ConnectError } from "@connectrpc/connect";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { clearSession } from "@/lib/auth";
import { profileClient } from "@/lib/grpc";
import {
  GetHeadToHeadResponseSchema,
  ProfileSchema,
} from "@/lib/grpc/gen/v1/profile_pb";
import {
  readBidderId,
  toProfile,
  useCrossings,
  useProfile,
} from "@/lib/profile";
import { signIn } from "@/lib/testing/live";

vi.mock("@/lib/grpc", () => ({
  profileClient: {
    getProfile: vi.fn(),
    getHeadToHead: vi.fn(),
    listCollections: vi.fn(),
  },
}));

const getProfile = vi.mocked(profileClient.getProfile);
const getHeadToHead = vi.mocked(profileClient.getHeadToHead);

const message = (init: MessageInitShape<typeof ProfileSchema>) =>
  create(ProfileSchema, init);
const crossing = create(GetHeadToHeadResponseSchema, {
  crossings: [{ auctionId: 7, yourBid: 5100, theirBid: 5200 }],
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  clearSession();
  window.history.replaceState(null, "", "/");
});

it("distingue ganar sin rivales de ganar por poco", () => {
  const { wins } = toProfile(
    message({ wins: [{ auctionId: 1 }, { auctionId: 2, margin: 50 }] }),
  );
  expect(wins.map(({ margin }) => margin)).toEqual([undefined, 50]);
});

it("distingue a quien nunca ha pujado de quien solo pujó en vivo", () => {
  expect(toProfile(message({})).firstBidAt).toBeNull();
  expect(toProfile(message({ firstBidAtUnixMs: 5n }))).toMatchObject({
    firstBidAt: new Date(5),
    wins: [],
    lostBids: [],
  });
});

it("no afirma hábitos que el backend no mandó", () => {
  expect(toProfile(message({ habits: {} })).habits).toEqual({});
});

it.each([
  ["?id=52", 52],
  ["", null],
  ["?id=", null],
  ["?id=abc", null],
  ["?id=-1", null],
  ["?id=1.5", null],
  ["?id=99999999999", null],
])("lee el postor de %s", (query, expected) => {
  window.history.replaceState(null, "", `/postor${query}`);
  expect(readBidderId()).toBe(expected);
});

it("no confunde un perfil que no existe con una falla", async () => {
  getProfile.mockRejectedValueOnce(new ConnectError("", Code.NotFound));
  const { result } = renderHook(() => useProfile(52));
  await waitFor(() => expect(result.current.state.status).toBe("missing"));
});

it("puede reintentar, y si falla al releer deja lo que ya se veía", async () => {
  getProfile.mockRejectedValueOnce(new Error("sin red"));
  const { result } = renderHook(() => useProfile(52));
  await waitFor(() => expect(result.current.state.status).toBe("failed"));

  getProfile.mockResolvedValueOnce(message({}));
  act(() => result.current.reload());
  await waitFor(() => expect(result.current.state.status).toBe("ready"));

  getProfile.mockRejectedValueOnce(new Error("sin red"));
  await act(async () => result.current.reload());
  expect(getProfile).toHaveBeenCalledTimes(3);
  expect(result.current.state.status).toBe("ready");
});

it("compara solo con sesión y nunca contigo", async () => {
  getHeadToHead.mockResolvedValue(crossing);
  const profile = toProfile(message({ bidder: { id: 52 } }));
  const { result } = renderHook(() => useCrossings(profile));
  act(() => signIn(52));
  expect(getHeadToHead).not.toHaveBeenCalled();

  act(() => signIn(1));
  await waitFor(() => expect(result.current).toHaveLength(1));

  act(() => clearSession());
  expect(result.current).toEqual([]);
});

it("sin la comparación, el perfil sigue", async () => {
  signIn(1);
  getHeadToHead.mockRejectedValueOnce(
    new ConnectError("", Code.Unauthenticated),
  );
  const profile = toProfile(message({}));
  const { result } = renderHook(() => useCrossings(profile));
  await waitFor(() => expect(console.warn).toHaveBeenCalled());
  expect(result.current).toEqual([]);
});

it("distingue un perfil privado ajeno del propio", () => {
  const bidder = { id: 52, alias: "nopal_87" };
  expect(toProfile(message({ bidder })).visibility).toBe("public");
  expect(toProfile(message({ bidder, isPrivate: true }))).toMatchObject({
    bidder,
    visibility: "hidden",
    wins: [],
  });
  expect(
    toProfile(message({ bidder, isPrivate: true, joinedAtUnixMs: 5n }))
      .visibility,
  ).toBe("onlyYou");
});

it("no compara con un perfil privado", () => {
  signIn(1);
  const profile = toProfile(message({ bidder: { id: 52 }, isPrivate: true }));
  renderHook(() => useCrossings(profile));
  expect(getHeadToHead).not.toHaveBeenCalled();
});

it("al cerrar sesión quita tu perfil privado, aunque ya no se pueda leer", async () => {
  signIn(52);
  getProfile.mockResolvedValueOnce(
    message({ bidder: { id: 52 }, isPrivate: true, joinedAtUnixMs: 5n }),
  );
  const { result } = renderHook(() => useProfile(52));
  await waitFor(() => expect(result.current.state.status).toBe("ready"));

  getProfile.mockRejectedValueOnce(new Error("sin red"));
  act(() => clearSession());
  expect(result.current.state.status).toBe("loading");
  await waitFor(() => expect(result.current.state.status).toBe("failed"));
});
