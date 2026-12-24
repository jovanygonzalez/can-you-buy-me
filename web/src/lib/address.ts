/**
 * Dirección de entrega de la cuenta, una por país: la guarda AccountService.
 * Con la sesión simulada (solo desarrollo) no hay backend y vive en memoria.
 */
import { create } from "@bufbuild/protobuf";
import { useCallback, useEffect, useState } from "react";

import { isMockSession } from "@/lib/alias";
import { accountClient } from "@/lib/grpc";
import { logError, toAppError, type FailureKind } from "@/lib/grpc/errors";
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
  /** Por qué no se pudo leer. */
  failure: FailureKind | null;
  retry: () => void;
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
  const [failure, setFailure] = useState<FailureKind | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // La de una cuenta no debe verse en la siguiente.
    setAddress(isMockSession() ? null : undefined);
    setFailure(null);
    if (userId === null || !needed) return;
    let current = true;
    accountClient.getAccount({}).then(
      ({ addresses }) => current && setAddress(pick(addresses, country)),
      (error: unknown) => {
        logError("GetAccount", error);
        if (current) setFailure(toAppError(error).kind);
      },
    );
    return () => {
      current = false;
    };
  }, [userId, country, needed, attempt]);

  const save = useCallback(
    async (next: Address) => {
      if (isMockSession()) {
        setAddress(next);
        return;
      }
      const { addresses } = await accountClient.saveAddress({
        address: toMessage(country, next),
      });
      setAddress(pick(addresses, country));
      setFailure(null);
    },
    [country],
  );

  const retry = useCallback(() => setAttempt((count) => count + 1), []);

  return { address, failure, retry, save };
}
