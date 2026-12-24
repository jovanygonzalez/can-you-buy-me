import { create } from "@bufbuild/protobuf";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useAddress, type Address } from "@/lib/address";
import { clearSession } from "@/lib/auth";
import { accountClient, purchaseClient } from "@/lib/grpc";
import { AccountSchema } from "@/lib/grpc/gen/v1/account_pb";
import {
  ListMyPurchasesResponseSchema,
  PurchaseSchema,
  PurchaseStage as Stage,
} from "@/lib/grpc/gen/v1/purchase_pb";
import { toPurchase, usePurchases, type PurchasePieces } from "@/lib/purchases";
import { signIn } from "@/lib/testing/live";

vi.mock("@/lib/grpc", () => ({
  accountClient: { getAccount: vi.fn(), saveAddress: vi.fn() },
  purchaseClient: { listMyPurchases: vi.fn(), setPurchaseAddress: vi.fn() },
}));

const list = vi.mocked(purchaseClient.listMyPurchases);
const setAddress = vi.mocked(purchaseClient.setPurchaseAddress);
const getAccount = vi.mocked(accountClient.getAccount);
const saveAddress = vi.mocked(accountClient.saveAddress);

const pieces: PurchasePieces = {
  7: {
    title: "Máscara",
    href: "/drops/7",
    photo: { src: "/mascara.webp", alt: "" },
    palette: "mascara",
  },
};
const address: Address = {
  recipient: "Ana",
  phone: "5512345678",
  street: "Durango 100",
  neighborhood: "Roma",
  postalCode: "06700",
  city: "Cuauhtémoc",
  state: "CDMX",
  references: "",
};
const won = BigInt(Date.UTC(2026, 11, 24));
const message = (init: Parameters<typeof create<typeof PurchaseSchema>>[1]) =>
  create(PurchaseSchema, {
    auctionId: 7,
    countryCode: "MX",
    amount: 5800,
    wonAtUnixMs: won,
    ...init,
  });
const answer = (...purchases: ReturnType<typeof message>[]) =>
  create(ListMyPurchasesResponseSchema, { purchases });

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  clearSession();
});

it.each([
  [Stage.NEEDS_ADDRESS, "falta-direccion"],
  [Stage.PAYMENT_PENDING, "pago-en-proceso"],
  [Stage.PAYMENT_DECLINED, "pago-rechazado"],
  [Stage.PREPARING, "preparando-envio"],
  [Stage.SHIPPED, "en-camino"],
  [Stage.DELIVERED, "entregada"],
])("traduce la etapa %s a %s", (stage, expected) => {
  expect(toPurchase(message({ stage }), pieces).stage).toBe(expected);
});

it("no inventa lo que todavía no se sabe", () => {
  const purchase = toPurchase(message({ auctionId: 9 }), pieces);
  expect(purchase).toMatchObject({
    lot: "09",
    piece: null,
    address: null,
    shippingCost: null,
    trackingNumber: null,
    dates: { paid: null, shipped: null, delivered: null },
  });
});

it("distingue un envío gratis de uno por confirmar", () => {
  expect(toPurchase(message({ shippingCost: 0 }), pieces).shippingCost).toBe(0);
});

it("usa la fecha estimada hasta que la pieza llega", () => {
  const estimated = { estimatedDeliveryAtUnixMs: won + 5n };
  expect(toPurchase(message(estimated), pieces).dates.delivered).toEqual(
    new Date(Number(won) + 5),
  );
  expect(
    toPurchase(message({ ...estimated, deliveredAtUnixMs: won + 9n }), pieces)
      .dates.delivered,
  ).toEqual(new Date(Number(won) + 9));
});

it("no muestra las compras de una cuenta en la siguiente", async () => {
  signIn(1);
  list.mockResolvedValueOnce(answer(message({})));
  const { result } = renderHook(() => usePurchases(pieces));
  await waitFor(() => expect(result.current.purchases).toHaveLength(1));

  list.mockReturnValueOnce(new Promise(() => {}));
  act(() => signIn(2));
  expect(result.current.purchases).toBeNull();
});

it("avisa si no pudo leer y puede reintentar", async () => {
  signIn(1);
  list.mockRejectedValueOnce(new Error("sin red"));
  const { result } = renderHook(() => usePurchases(pieces));
  await waitFor(() => expect(result.current.failure).toBe("server"));

  list.mockResolvedValueOnce(answer());
  act(() => result.current.retry());
  await waitFor(() => expect(result.current.purchases).toEqual([]));
  expect(result.current.failure).toBeNull();
});

it("guarda la dirección solo en la compra elegida", async () => {
  signIn(1);
  list.mockResolvedValueOnce(
    answer(
      message({ auctionId: 8, countryCode: "BR", stage: Stage.NEEDS_ADDRESS }),
      message({ stage: Stage.NEEDS_ADDRESS }),
    ),
  );
  const { result } = renderHook(() => usePurchases(pieces));
  await waitFor(() => expect(result.current.purchases).toHaveLength(2));

  setAddress.mockResolvedValueOnce(
    message({ stage: Stage.PREPARING, address: { ...address } }),
  );
  await act(() =>
    result.current.saveAddress(result.current.purchases![1], address),
  );
  expect(setAddress.mock.calls[0][0]).toMatchObject({
    auctionId: 7,
    address: { ...address, countryCode: "MX" },
  });
  expect(result.current.purchases).toMatchObject([
    { auctionId: 8, stage: "falta-direccion", address: null },
    { auctionId: 7, stage: "preparando-envio", address },
  ]);
});

it("lee y guarda la dirección del país pedido", async () => {
  signIn(1);
  getAccount.mockResolvedValueOnce(
    create(AccountSchema, { addresses: [{ ...address, countryCode: "MX" }] }),
  );
  const { result } = renderHook(() => useAddress("BR"));
  expect(result.current.address).toBeUndefined();
  await waitFor(() => expect(result.current.address).toBeNull());

  const brazil = { ...address, street: "Rua A 1" };
  saveAddress.mockRejectedValueOnce(new Error("sin red"));
  await expect(result.current.save(brazil)).rejects.toThrow("sin red");
  expect(result.current.address).toBeNull();

  saveAddress.mockResolvedValueOnce(
    create(AccountSchema, { addresses: [{ ...brazil, countryCode: "BR" }] }),
  );
  await act(() => result.current.save(brazil));
  expect(result.current.address).toEqual(brazil);
});

it("al reintentar la dirección conserva el error hasta tener respuesta", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  signIn(1);
  getAccount.mockRejectedValueOnce(new Error("sin red"));
  const { result } = renderHook(() => useAddress("MX"));
  await waitFor(() => expect(result.current.failure).not.toBeNull());
  expect(result.current.retrying).toBe(false);

  getAccount.mockResolvedValueOnce(
    create(AccountSchema, { addresses: [{ ...address, countryCode: "MX" }] }),
  );
  act(() => result.current.retry());
  expect(result.current.retrying).toBe(true);
  expect(result.current.failure).not.toBeNull();

  await waitFor(() => expect(result.current.retrying).toBe(false));
  expect(result.current).toMatchObject({ address, failure: null });
});
