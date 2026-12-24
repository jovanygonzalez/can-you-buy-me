import { CircleAlert, CircleCheck, CreditCard, Lock } from "lucide-react";
import type { FormEvent } from "react";

import {
  AccountSection,
  SavedValue,
} from "@/components/account/account-section";
import { StatusStrip } from "@/components/live/status-strip";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { sampleCard, type CardState } from "@/lib/mock/account";
import { cn } from "@/lib/utils";

interface CardSectionProps {
  card: CardState;
  onSave: (card: CardState) => void;
}

/** Tarjeta con la que se puja. */
export function CardSection({ card, onSave }: CardSectionProps) {
  return (
    <AccountSection
      title="Tarjeta"
      description="Solo se cobra si ganas."
      form={(close) => (
        <CardForm
          onCancel={close}
          onSave={() => {
            onSave({ status: "saved", card: sampleCard });
            close();
          }}
        />
      )}
    >
      {(edit) => <CurrentCard card={card} onEdit={edit} />}
    </AccountSection>
  );
}

function CurrentCard({
  card,
  onEdit,
}: {
  card: CardState;
  onEdit: () => void;
}) {
  if (card.status === "declined") {
    return (
      <div className="flex flex-col items-start gap-4">
        <div role="alert" className="w-full">
          <StatusStrip icon={CircleAlert} tone="danger">
            Tu banco no aceptó la tarjeta. Prueba con otra.
          </StatusStrip>
        </div>
        <Button size="xl" onClick={onEdit} className="px-6 max-[640px]:w-full">
          Usar otra tarjeta
        </Button>
      </div>
    );
  }
  if (card.status === "none") {
    return (
      <SavedValue
        icon={CreditCard}
        title="Agrega una tarjeta para pujar"
        action={
          <Button
            size="xl"
            onClick={onEdit}
            className="px-6 max-[640px]:w-full"
          >
            Agregar tarjeta
          </Button>
        }
      >
        Crédito o débito
      </SavedValue>
    );
  }
  const { brand, last4, expires } = card.card;
  return (
    <div className="flex flex-col gap-4">
      <SavedValue
        icon={CreditCard}
        title={
          <>
            {brand} <span aria-hidden="true">•••• </span>
            <span className="sr-only">terminación </span>
            {last4}
          </>
        }
        action={
          <Button
            variant="outline"
            onClick={onEdit}
            className="rounded-cybm text-base font-semibold"
          >
            Cambiar tarjeta
          </Button>
        }
      >
        Vence {expires}
      </SavedValue>
      <StatusStrip icon={CircleCheck} tone="success">
        Ya puedes pujar
      </StatusStrip>
    </div>
  );
}

/**
 * Los campos son de muestra y no se pueden escribir: aquí va el Payment
 * Element de Stripe. Nunca capturar un número de tarjeta en un campo propio.
 */
const SAMPLE_FIELDS = [
  {
    id: "numero",
    label: "Número de tarjeta",
    value: "4242 4242 4242 4242",
    wide: true,
  },
  { id: "vencimiento", label: "Vencimiento", value: "08 / 29" },
  { id: "codigo", label: "Código de seguridad", value: "123" },
];

function CardForm({
  onSave,
  onCancel,
}: {
  onSave: () => void;
  onCancel: () => void;
}) {
  function submit(event: FormEvent) {
    event.preventDefault();
    onSave();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-4 rounded-cybm bg-cybm-mist p-5">
        <div className="grid grid-cols-2 items-end gap-4">
          {SAMPLE_FIELDS.map(({ id, label, value, wide }) => (
            <Field key={id} className={cn("gap-1.5", wide && "col-span-full")}>
              <FieldLabel
                htmlFor={`tarjeta-${id}`}
                className="text-[15px] leading-[21px] font-semibold"
              >
                {label}
              </FieldLabel>
              <Input
                id={`tarjeta-${id}`}
                readOnly
                value={value}
                className="h-12 rounded-cybm bg-cybm-surface px-3.5 md:text-base"
              />
            </Field>
          ))}
        </div>
        <p className="flex gap-2 text-[15px] leading-[21px] text-cybm-muted">
          <Lock
            aria-hidden="true"
            className="size-5 shrink-0"
            strokeWidth={1.7}
          />
          Stripe guarda tu tarjeta. Nosotros no vemos el número completo.
        </p>
      </div>
      {/* Este permiso es el que deja cobrar al ganador sin pedirle confirmar. */}
      <p className="text-[15px] leading-[21px] text-pretty text-cybm-muted">
        Al guardarla aceptas que cobremos tu puja y el envío si ganas. Si no
        ganas, no se cobra nada.
      </p>
      <div className="flex flex-wrap gap-3 max-[640px]:*:flex-auto">
        <Button type="submit" size="xl" className="px-6">
          Guardar tarjeta
        </Button>
        <Button type="button" size="xl" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
