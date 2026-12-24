import { MapPin } from "lucide-react";

import {
  AccountSection,
  SavedValue,
} from "@/components/account/account-section";
import { AddressForm } from "@/components/purchases/address-form";
import { Button } from "@/components/ui/button";
import type { SavedAddress } from "@/lib/address";

/** Dirección que se copia a cada compra nueva. */
export function AddressSection({ address, failed, save }: SavedAddress) {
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
        address === undefined ? (
          <p role="status" className="leading-[25px] text-cybm-muted">
            {failed
              ? "No pudimos cargar tu dirección. Vuelve a cargar la página."
              : "Cargando…"}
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
