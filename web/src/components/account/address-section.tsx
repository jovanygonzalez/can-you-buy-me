import { MapPin } from "lucide-react";

import {
  AccountSection,
  SavedValue,
} from "@/components/account/account-section";
import { InlineError } from "@/components/errors/inline-error";
import { AddressForm } from "@/components/purchases/address-form";
import { Button } from "@/components/ui/button";
import type { SavedAddress } from "@/lib/address";

/** Dirección que se copia a cada compra nueva. */
export function AddressSection({
  address,
  failure,
  retrying,
  retry,
  save,
}: SavedAddress) {
  return (
    <AccountSection
      title="Dirección de entrega"
      description="Aquí enviamos lo que ganes. Cambiarla no mueve una compra en curso."
      form={(close) => (
        <AddressForm
          embedded
          initial={address ?? undefined}
          onCancel={close}
          onSave={async (next) => {
            await save(next);
            close();
          }}
        />
      )}
    >
      {(edit) =>
        failure ? (
          <InlineError
            title="No pudimos cargar tu dirección"
            body="Tu dirección guardada no cambió."
            retrying={retrying}
            onRetry={retry}
          />
        ) : address === undefined ? (
          <p role="status" className="leading-[25px] text-cybm-muted">
            Cargando…
          </p>
        ) : (
          <SavedValue
            icon={MapPin}
            title={address ? address.recipient : "Todavía no tienes dirección"}
            action={
              <Button
                variant="outline"
                onClick={edit}
                className="rounded-cybm text-base font-semibold"
              >
                {address ? "Cambiar dirección" : "Agregar dirección"}
              </Button>
            }
          >
            {address ? (
              <>
                <p>{address.street}</p>
                <p>
                  {address.neighborhood}, {address.postalCode}
                </p>
                <p>
                  {address.city}, {address.state}
                </p>
                {address.references && <p>{address.references}</p>}
                <p>Tel. {address.phone}</p>
              </>
            ) : (
              <p>Puedes agregarla ahora o cuando ganes.</p>
            )}
          </SavedValue>
        )
      }
    </AccountSection>
  );
}
