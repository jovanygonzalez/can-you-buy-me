/**
 * Dirección de entrega de la cuenta, una por país: la guarda AccountService.
 * Con la sesión simulada (solo desarrollo) no hay backend y vive en memoria.
 */
import { create } from "@bufbuild/protobuf";
import { useCallback, useEffect, useState } from "react";

import { isMockSession } from "@/lib/alias";
import { TIMEOUT_MS } from "@/lib/auction-feed";
import { accountClient } from "@/lib/grpc";
import {
  AddressSchema,
  type Address as AddressMessage,
} from "@/lib/grpc/gen/v1/account_pb";
import type { Country } from "@/lib/market";
import { useUserId } from "@/lib/use-session";

export interface Address {
  recipient: string;
  phone: string;
  street: string;
  neighborhood: string;
  postalCode: string;
  city: string;
  state: string;
  /** Señas para quien entrega. */
  references?: string;
}

export function fromMessage(message: AddressMessage): Address {
  const { recipient, phone, street, neighborhood } = message;
  const { postalCode, city, state, references } = message;
  return {
    recipient,
    phone,
    street,
    neighborhood,
    postalCode,
    city,
    state,
    references,
  };
}

export const toMessage = (country: Country, address: Address) =>
  create(AddressSchema, { ...address, countryCode: country });

function pick(addresses: AddressMessage[], country: Country): Address | null {
  const found = addresses.find(({ countryCode }) => countryCode === country);
  return found ? fromMessage(found) : null;
}

export interface SavedAddress {
  /** `undefined` mientras no se sabe; `null` si no tiene. */
  address: Address | null | undefined;
  failed: boolean;
  /** Falla si no se pudo guardar. */
  save: (address: Address) => Promise<void>;
}

/**
 * La dirección de quien tiene la sesión. Sin sesión no se sabe. Con `needed` en
 * false no se pregunta.
 */
export function useAddress(country: Country, needed = true): SavedAddress {
  const userId = useUserId();
  const [address, setAddress] = useState<Address | null>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    // La de una cuenta no debe verse en la siguiente.
    setAddress(isMockSession() ? null : undefined);
    setFailed(false);
    if (userId === null || !needed) return;
    let current = true;
    accountClient.getAccount({}, { timeoutMs: TIMEOUT_MS }).then(
      ({ addresses }) => current && setAddress(pick(addresses, country)),
      (error: unknown) => {
        console.warn("GetAccount:", error);
        if (current) setFailed(true);
      },
    );
    return () => {
      current = false;
    };
  }, [userId, country, needed]);

  const save = useCallback(
    async (next: Address) => {
      if (isMockSession()) {
        setAddress(next);
        return;
      }
      const { addresses } = await accountClient.saveAddress(
        { address: toMessage(country, next) },
        { timeoutMs: TIMEOUT_MS },
      );
      setAddress(pick(addresses, country));
      setFailed(false);
    },
    [country],
  );

  return { address, failed, save };
}
