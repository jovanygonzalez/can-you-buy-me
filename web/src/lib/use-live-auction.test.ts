import { Code, ConnectError } from "@connectrpc/connect";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ErrorDetailSchema, ErrorReason } from "@/lib/grpc/gen/v1/errors_pb";
import { account, auctionClient, newAuction } from "@/lib/testing/fake-backend";
import { after, signIn, useFakeClock, wait } from "@/lib/testing/live";
import { useLiveAuction } from "@/lib/use-live-auction";

vi.mock("@/lib/grpc", () => import("@/lib/testing/fake-backend"));
vi.mock("@/lib/nats", () => import("@/lib/testing/fake-backend"));

useFakeClock();
beforeEach(() => signIn(account.id));

async function open(auction = newAuction()) {
  const { result } = renderHook(() => useLiveAuction(auction.id));
  await wait();
  const card = () => {
    if (!result.current.auction) throw new Error("Todavía no hay precio");
    return result.current.auction;
  };
  return { auction, card, result };
}

describe("quién va ganando", () => {
  it("sin pujas muestra el precio de salida y a nadie", async () => {
    const { card } = await open();
    expect(card()).toMatchObject({
      price: 1000,
      leader: null,
      standing: "neutral",
    });
  });

  it("pasa de ganando a superado cuando alguien puja más", async () => {
    const { auction, card } = await open();
    await after(() => card().placeBid(1000));
    expect(card()).toMatchObject({
      price: 1000,
      leader: "me",
      standing: "winning",
      sending: false,
      rejection: null,
    });

    await after(() => auction.bid(1100, 52, "Lince"));
    expect(card()).toMatchObject({
      price: 1100,
      leader: { id: 52, alias: "Lince" },
      standing: "outbid",
    });
  });

  it("no dice superado a quien solo está viendo", async () => {
    const { auction, card } = await open();
    await after(() => auction.bid(1000));
    expect(card().standing).toBe("neutral");
  });

  it("al recargar recuerda que ya habías pujado", async () => {
    const auction = newAuction();
    auction.store(1000, account.id);
    auction.store(1100, 52);
    const { card } = await open(auction);
    expect(card().standing).toBe("outbid");
    expect(card().bids.map((bid) => bid.bidder)).toEqual([
      { id: 52, alias: "" },
      null,
    ]);
  });

  it("al cerrar, quien ganó sigue como ganador", async () => {
    const { auction, card } = await open();
    await after(() => card().placeBid(1000));
    await after(() => auction.close());
    expect(card()).toMatchObject({ status: "closed", standing: "winning" });
  });
});

it("sin precio dice por qué, y al reintentar lo muestra", async () => {
  const down = vi
    .spyOn(auctionClient, "getAuction")
    .mockRejectedValue(new ConnectError("caído", Code.Unavailable));
  const { result } = await open();
  expect(result.current).toMatchObject({ auction: null, problem: "server" });

  down.mockRestore();
  await after(() => void result.current.retry());
  expect(result.current).toMatchObject({
    auction: { price: 1000 },
    problem: null,
  });
});

describe("puja que no entra", () => {
  it("alguien pujó antes: lo dice y muestra el precio nuevo", async () => {
    const { auction, card } = await open();
    auction.store(1500);
    await after(() => card().placeBid(1000));
    expect(card()).toMatchObject({
      price: 1500,
      rejection: "outpaced",
      standing: "neutral",
    });
  });

  it("la subasta ya cerró", async () => {
    const { auction, card } = await open();
    auction.status = "closed";
    auction.version++;
    await after(() => card().placeBid(1000));
    expect(card()).toMatchObject({ status: "closed", rejection: "closed" });
  });

  it.each([
    [Code.Unauthenticated, "session"],
    [Code.Unavailable, "failed"],
  ])("error %s del backend: %s", async (code, reason) => {
    const { card } = await open();
    vi.spyOn(auctionClient, "placeBid").mockRejectedValue(
      new ConnectError("error", code),
    );
    await after(() => card().placeBid(1000));
    expect(card()).toMatchObject({ rejection: reason, sending: false });
  });

  it("la cuenta ya no existe", async () => {
    const { card } = await open();
    vi.spyOn(auctionClient, "placeBid").mockRejectedValue(
      new ConnectError("", Code.Unauthenticated, undefined, [
        {
          desc: ErrorDetailSchema,
          value: { reason: ErrorReason.ACCOUNT_REMOVED },
        },
      ]),
    );
    await after(() => card().placeBid(1000));
    expect(card()).toMatchObject({ rejection: "removed", sending: false });
  });

  it("si se pierde la respuesta pero la puja entró, vas ganando", async () => {
    const { auction, card } = await open();
    vi.spyOn(auctionClient, "placeBid").mockImplementation(async () => {
      auction.store(1000, account.id);
      throw new ConnectError("sin respuesta", Code.DeadlineExceeded);
    });
    await after(() => card().placeBid(1000));
    expect(card().standing).toBe("winning");
  });
});

it("dos toques seguidos mandan una sola puja", async () => {
  const { card } = await open();
  const send = vi.spyOn(auctionClient, "placeBid");
  await after(() => {
    card().placeBid(1000);
    card().placeBid(1000);
  });
  expect(send).toHaveBeenCalledTimes(1);
});

it("avisa del tiempo extra solo si la puja movió el reloj", async () => {
  const { auction, card } = await open();
  await after(() => auction.bid(1000));
  expect(card()).toMatchObject({ pulsing: true, extended: false });

  auction.closesAt -= 570_000;
  auction.version++;
  await after(() => auction.broadcast());
  await after(() => auction.bid(1100));
  expect(card().extended).toBe(true);
  await wait(4500);
  expect(card().extended).toBe(false);
});

it("al reconectar avisa y luego vuelve a la normalidad", async () => {
  const { auction, card } = await open();
  const down = vi
    .spyOn(auctionClient, "getAuction")
    .mockRejectedValue(new ConnectError("caído", Code.Unavailable));
  await wait(16_000);
  expect(card().connection).toBe("reconnecting");
  down.mockRestore();
  await after(() => auction.broadcast());
  expect(card().connection).toBe("restored");
  await wait(3000);
  expect(card().connection).toBe("live");
});

it("al cerrar sesión deja de tratarte como quien pujó", async () => {
  const { auction, card } = await open();
  await after(() => card().placeBid(1000));
  await after(() => auction.bid(1100));
  const { clearSession } = await import("@/lib/auth");
  act(clearSession);
  await wait();
  expect(card().standing).toBe("neutral");
});
