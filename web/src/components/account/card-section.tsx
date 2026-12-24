import { CircleAlert, CircleCheck, CreditCard, Lock } from "lucide-react";
import type { FormEvent, ReactNode } from "react";

import {
  AccountSection,
  SavedValue,
} from "@/components/account/account-section";
import { InlineError } from "@/components/errors/inline-error";
import { StatusStrip } from "@/components/live/status-strip";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { sampleCard, type CardState, type SavedCard } from "@/lib/mock/account";
import { cn } from "@/lib/utils";

interface CardSectionProps {
  card: CardState;
  onChange: (card: CardState) => void;
}

/** Tarjeta con la que se puja. */
export function CardSection({ card, onChange }: CardSectionProps) {
  const save = () => onChange({ status: "saved", card: sampleCard });
  return (
    <AccountSection
      title="Tarjeta"
      description="Solo se cobra si ganas."
      form={(close) => (
        <CardForm
          onCancel={close}
          onSave={() => {
            save();
            close();
          }}
        />
      )}
    >
      {(edit) => (
        <CurrentCard
          card={card}
          onEdit={edit}
          onConfirm={save}
          onRetryConfirm={() => onChange({ status: "verify" })}
        />
      )}
    </AccountSection>
  );
}

interface CurrentCardProps {
  card: CardState;
  onEdit: () => void;
  /** Confirmar con el banco; con Stripe abrirá su ventana. */
  onConfirm: () => void;
  onRetryConfirm: () => void;
}

function CurrentCard({
  card,
  onEdit,
  onConfirm,
  onRetryConfirm,
}: CurrentCardProps) {
  const otherCard = { label: "Usar otra tarjeta", onClick: onEdit };

  switch (card.status) {
    case "none":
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
    case "unavailable":
      return (
        <InlineError
          title="No pudimos abrir el formulario de la tarjeta"
          body="El servicio de pagos no responde. No se guardó ningún cambio."
          onRetry={onEdit}
        />
      );
    case "declined":
      return (
        <CardProblem
          text="Tu banco no aceptó la tarjeta. No se guardó; prueba con otra."
          action={otherCard}
        />
      );
    case "verify":
      return (
        <CardProblem
          pending
          text="Tu banco quiere confirmar que eres tú. La tarjeta todavía no está guardada."
          action={{ label: "Confirmar con mi banco", onClick: onConfirm }}
          secondary={otherCard}
        />
      );
    case "verifyFailed":
      return (
        <CardProblem
          text="No se completó la confirmación con tu banco. La tarjeta no se guardó."
          action={{ label: "Intentar de nuevo", onClick: onRetryConfirm }}
          secondary={otherCard}
        />
      );
    case "expired":
      return (
        <CardProblem
          text="Tu tarjeta venció. Agrega otra para volver a pujar."
          action={{ label: "Cambiar tarjeta", onClick: onEdit }}
        >
          <SavedValue icon={CreditCard} title={<CardName card={card.card} />}>
            Venció {card.card.expires}
          </SavedValue>
        </CardProblem>
      );
    case "saved":
      return (
        <div className="flex flex-col gap-4">
          <SavedValue
            icon={CreditCard}
            title={<CardName card={card.card} />}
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
            Vence {card.card.expires}
          </SavedValue>
          <StatusStrip icon={CircleCheck} tone="success">
            Ya puedes pujar
          </StatusStrip>
        </div>
      );
  }
}

function CardName({ card: { brand, last4 } }: { card: SavedCard }) {
  return (
    <>
      {brand} <span aria-hidden="true">•••• </span>
      <span className="sr-only">terminación </span>
      {last4}
    </>
  );
}

interface CardAction {
  label: string;
  onClick: () => void;
}

/** La tarjeta no sirve para pujar: qué pasó y qué hacer. */
function CardProblem({
  text,
  action,
  secondary,
  pending = false,
  children,
}: {
  text: string;
  action: CardAction;
  secondary?: CardAction;
  /** Falta un paso, pero nada ha fallado. */
  pending?: boolean;
  /** La tarjeta guardada, si hay. */
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4">
      {children}
      <div role={pending ? "status" : "alert"}>
        <StatusStrip
          icon={pending ? Lock : CircleAlert}
          tone={pending ? "neutral" : "danger"}
        >
          {text}
        </StatusStrip>
      </div>
      <div className="flex flex-wrap gap-3 max-[640px]:*:w-full">
        <Button size="xl" onClick={action.onClick} className="px-6">
          {action.label}
        </Button>
        {secondary && (
          <Button
            size="xl"
            variant="ghost"
            onClick={secondary.onClick}
            className="px-6"
          >
            {secondary.label}
          </Button>
        )}
      </div>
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
