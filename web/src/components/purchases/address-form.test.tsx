import { Code, ConnectError } from "@connectrpc/connect";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { AddressForm } from "@/components/purchases/address-form";
import {
  ErrorDetailSchema,
  ErrorReason,
  type ErrorDetail,
} from "@/lib/grpc/gen/v1/errors_pb";

afterEach(cleanup);

const address = {
  recipient: "Ana",
  phone: "5512345678",
  street: "Durango 100",
  neighborhood: "Roma",
  postalCode: "06700",
  city: "Cuauhtémoc",
  state: "CDMX",
};

function saveFailingWith(code: Code, value: Partial<ErrorDetail>) {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const error = new ConnectError("dev message", code, undefined, [
    { desc: ErrorDetailSchema, value },
  ]);
  render(
    <AddressForm initial={address} onSave={() => Promise.reject(error)} />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Guardar dirección" }));
}

it("marca el campo que rechazó el servidor", async () => {
  saveFailingWith(Code.InvalidArgument, {
    reason: ErrorReason.INVALID_FIELDS,
    fields: [{ field: "address.postal_code" }] as ErrorDetail["fields"],
  });
  await screen.findByText("Escribe un código postal de 5 dígitos");
  expect(document.activeElement).toBe(screen.getByLabelText("Código postal"));
  expect(screen.queryByText(/No pudimos guardar/)).toBeNull();
});

it("dice si la compra ya salió y nunca muestra el mensaje del backend", async () => {
  saveFailingWith(Code.FailedPrecondition, {
    reason: ErrorReason.PURCHASE_SHIPPED,
  });
  await screen.findByText(/ya salió/);
  expect(screen.queryByText(/dev message/)).toBeNull();
});
