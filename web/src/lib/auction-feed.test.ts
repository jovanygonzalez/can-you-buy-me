import { Code, ConnectError } from "@connectrpc/connect";
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useAuctionFeed } from "@/lib/auction-feed";
import {
  auctionClient,
  newAuction,
  serverNow,
} from "@/lib/testing/fake-backend";
import { after, useFakeClock, wait } from "@/lib/testing/live";

vi.mock("@/lib/grpc", () => import("@/lib/testing/fake-backend"));
vi.mock("@/lib/nats", () => import("@/lib/testing/fake-backend"));

useFakeClock();

async function watch(auction = newAuction()) {
  const { result } = renderHook(() => useAuctionFeed(auction.id));
  await wait();
  return { auction, view: () => result.current };
}

describe("precio", () => {
  it("empieza con lo que dice GetAuction y sigue con NATS", async () => {
    const { auction, view } = await watch();
    expect(view().data?.state.highestBid).toBe(0);
    expect(view().data?.terms).toMatchObject({ basePrice: 1000 });

    await after(() => auction.bid(1100, 52, "Lince"));
    expect(view().data?.state).toMatchObject({
      highestBid: 1100,
      highestBidderAlias: "Lince",
    });
  });

  it("ignora un mensaje viejo que llega tarde", async () => {
    const { auction, view } = await watch();
    auction.store(1100);
    const late = auction.event();
    await after(() => auction.bid(1200));
    await after(() => auction.broadcast(late));
    expect(view().data?.state.highestBid).toBe(1200);
  });

  it("un GetAuction lento no pisa una puja más nueva", async () => {
    const auction = newAuction();
    const old = await auctionClient.getAuction({ auctionId: auction.id });
    vi.spyOn(auctionClient, "getAuction").mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve(old), 1000)),
    );
    const { view } = await watch(auction);
    await after(() => auction.bid(1100));
    await wait(1000);
    expect(view().data?.state.highestBid).toBe(1100);
  });
});

describe("reloj", () => {
  it("usa la hora del servidor aunque el teléfono esté mal", async () => {
    vi.setSystemTime(serverNow() - 3_600_000);
    const auction = newAuction();
    auction.closesAt = serverNow() + 120_000;
    const { view } = await watch(auction);
    expect(view().secondsLeft).toBe(120);
    await wait(30_000);
    expect(view().secondsLeft).toBe(90);
  });

  it("un mensaje lento no atrasa el reloj", async () => {
    const auction = newAuction();
    auction.closesAt = serverNow() + 60_000;
    const { view } = await watch(auction);
    const slow = auction.event();
    await wait(4000);
    const before = view().secondsLeft;
    await after(() => auction.broadcast(slow));
    expect(view().secondsLeft).toBe(before);
  });

  it("vuelve a 2:00 con una puja de último momento", async () => {
    const auction = newAuction();
    auction.closesAt = serverNow() + 30_000;
    const { view } = await watch(auction);
    expect(view().secondsLeft).toBe(30);
    await after(() => auction.bid(1100));
    expect(view().secondsLeft).toBe(120);
  });

  it("no baja de cero", async () => {
    const auction = newAuction();
    auction.closesAt = serverNow() + 2000;
    const { view } = await watch(auction);
    await wait(10_000);
    expect(view().secondsLeft).toBe(0);
  });
});

describe("conexión", () => {
  it("si NATS se calla, pregunta y recupera la puja perdida", async () => {
    const { auction, view } = await watch();
    auction.store(1100);
    await wait(11_000);
    expect(view().data?.state.highestBid).toBe(1100);
    expect(view().stale).toBe(false);
  });

  it("avisa tras 15 s sin noticias y se recupera sola", async () => {
    const { auction, view } = await watch();
    const down = vi
      .spyOn(auctionClient, "getAuction")
      .mockRejectedValue(new ConnectError("caído", Code.Unavailable));
    await wait(14_000);
    expect(view().stale).toBe(false);
    await wait(2000);
    expect(view().stale).toBe(true);
    // El último precio sigue en pantalla.
    expect(view().data).not.toBeNull();

    down.mockRestore();
    await after(() => auction.broadcast());
    expect(view().stale).toBe(false);
  });

  it("distingue una subasta que no existe de un error de red", async () => {
    const spy = vi.spyOn(auctionClient, "getAuction");
    spy.mockRejectedValue(new ConnectError("no existe", Code.NotFound));
    expect((await watch()).view().problem).toBe("missing");
    spy.mockRejectedValue(new ConnectError("caído", Code.Unavailable));
    expect((await watch()).view().problem).toBe("error");
  });
});
