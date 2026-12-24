import { renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { useAuctionFeed } from "@/lib/auction-feed";
import { useBidHistory } from "@/lib/bid-history";
import { auctionClient, newAuction } from "@/lib/testing/fake-backend";
import { after, useFakeClock, wait } from "@/lib/testing/live";

vi.mock("@/lib/grpc", () => import("@/lib/testing/fake-backend"));
vi.mock("@/lib/nats", () => import("@/lib/testing/fake-backend"));

useFakeClock();

async function watch(auction = newAuction()) {
  const { result } = renderHook(() => {
    useAuctionFeed(auction.id);
    return useBidHistory(auction.id);
  });
  await wait();
  return { auction, amounts: () => result.current.map((bid) => bid.amount) };
}

it("muestra lo guardado y agrega arriba las pujas nuevas", async () => {
  const auction = newAuction();
  auction.store(1000);
  auction.store(1100);
  const { amounts } = await watch(auction);
  expect(amounts()).toEqual([1100, 1000]);
  await after(() => auction.bid(1200));
  expect(amounts()).toEqual([1200, 1100, 1000]);
});

it("no repite una puja cuando el estado se repite cada 5 s", async () => {
  const { auction, amounts } = await watch();
  await after(() => auction.bid(1000));
  await after(() => auction.broadcast());
  expect(amounts()).toEqual([1000]);
});

it("vuelve a pedir la lista si se perdió una puja", async () => {
  const { auction, amounts } = await watch();
  await after(() => auction.bid(1000));
  auction.store(1100);
  await after(() => auction.bid(1200));
  await wait(3000);
  expect(amounts()).toEqual([1200, 1100, 1000]);
});

it("conserva la puja que llega mientras carga la lista", async () => {
  const auction = newAuction();
  auction.store(1000);
  const old = await auctionClient.listBids({ auctionId: auction.id });
  vi.spyOn(auctionClient, "listBids").mockImplementationOnce(
    () => new Promise((resolve) => setTimeout(() => resolve(old), 1000)),
  );
  const { amounts } = await watch(auction);
  await after(() => auction.bid(1100));
  // Nunca una lista a medias.
  expect(amounts()).toEqual([]);
  await wait(1000);
  expect(amounts()).toEqual([1100, 1000]);
});
