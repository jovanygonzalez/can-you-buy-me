import { useId, useState, type FormEvent, type HTMLAttributes } from "react";

import { useMarket } from "@/components/market-context";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { Address } from "@/lib/address";
import { ErrorReason, logError, toAppError } from "@/lib/grpc/errors";
import type { Country } from "@/lib/market";
import { failureText } from "@/lib/messages";
import { cn } from "@/lib/utils";

interface FieldSpec {
  name: keyof Address;
  label: string;
  autoComplete: string;
  placeholder?: string;
  type?: "text" | "tel";
  inputMode?: HTMLAttributes<HTMLInputElement>["inputMode"];
  /** Deja solo lo que se guarda; por defecto quita espacios a los lados. */
  clean?: (value: string) => string;
  /** Por defecto basta con que no esté vacío. */
  pattern?: RegExp;
  /** Mensaje si está vacío o no cumple; sin mensaje, es opcional. */
  error?: string;
  /** Ocupa las dos columnas. */
  wide?: boolean;
}

/** Nombre del campo en los errores del backend: "address.postal_code". */
const serverField = (name: keyof Address) =>
  `address.${name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)}`;

const digits = (value: string) => value.replace(/[\s()+.-]/g, "");

const MX_FIELDS: FieldSpec[] = [
  {
    name: "recipient",
    label: "Quién recibe",
    autoComplete: "name",
    placeholder: "Nombre y apellido",
    error: "Escribe quién recibe la pieza",
  },
  {
    name: "phone",
    label: "Teléfono",
    autoComplete: "tel",
    placeholder: "10 dígitos",
    type: "tel",
    // El autocompletado suele agregar la lada +52.
    clean: (value) => digits(value).replace(/^52(?=\d{10}$)/, ""),
    pattern: /^\d{10}$/,
    error: "Escribe un teléfono de 10 dígitos",
  },
  {
    name: "street",
    label: "Calle y número",
    autoComplete: "street-address",
    placeholder: "Con número interior, si tiene",
    error: "Escribe la calle y el número",
    wide: true,
  },
  {
    name: "postalCode",
    label: "Código postal",
    autoComplete: "postal-code",
    placeholder: "5 dígitos",
    inputMode: "numeric",
    pattern: /^\d{5}$/,
    error: "Escribe un código postal de 5 dígitos",
  },
  {
    name: "neighborhood",
    label: "Colonia",
    autoComplete: "address-level3",
    error: "Escribe la colonia",
  },
  {
    name: "city",
    label: "Ciudad o municipio",
    autoComplete: "address-level2",
    error: "Escribe la ciudad o el municipio",
  },
  {
    name: "state",
    label: "Estado",
    autoComplete: "address-level1",
    error: "Escribe el estado",
  },
  {
    name: "references",
    label: "Referencias (opcional)",
    autoComplete: "off",
    placeholder: "Color de la fachada, entre qué calles",
    wide: true,
  },
];

const BR_FIELDS: FieldSpec[] = [
  {
    name: "recipient",
    label: "Quem recebe",
    autoComplete: "name",
    placeholder: "Nome e sobrenome",
    error: "Digite quem vai receber a peça",
  },
  {
    name: "phone",
    label: "Telefone",
    autoComplete: "tel",
    placeholder: "DDD e número",
    type: "tel",
    // Fijo de 10 dígitos o celular de 11; puede venir con +55.
    clean: (value) => digits(value).replace(/^55(?=\d{10,11}$)/, ""),
    pattern: /^\d{10,11}$/,
    error: "Digite um telefone com DDD",
  },
  {
    name: "postalCode",
    label: "CEP",
    autoComplete: "postal-code",
    placeholder: "8 dígitos",
    inputMode: "numeric",
    clean: digits,
    pattern: /^\d{8}$/,
    error: "Digite um CEP de 8 dígitos",
  },
  {
    name: "street",
    label: "Rua e número",
    autoComplete: "street-address",
    placeholder: "Com complemento, se tiver",
    error: "Digite a rua e o número",
  },
  {
    name: "neighborhood",
    label: "Bairro",
    autoComplete: "address-level3",
    error: "Digite o bairro",
  },
  {
    name: "city",
    label: "Cidade",
    autoComplete: "address-level2",
    error: "Digite a cidade",
  },
  {
    name: "state",
    label: "Estado",
    autoComplete: "address-level1",
    error: "Digite o estado",
  },
];

const FIELDS: Record<Country, FieldSpec[]> = { MX: MX_FIELDS, BR: BR_FIELDS };

interface AddressFormProps {
  /** Si falla, el formulario se queda abierto y lo dice. */
  onSave: (address: Address) => void | Promise<void>;
  /** Dentro de una ventana o sección, que ya pone el título. */
  embedded?: boolean;
  /** Dirección que se está cambiando. */
  initial?: Address;
  /** Sin esto no hay botón para cancelar. */
  onCancel?: () => void;
  note?: string;
}

/** Dirección de entrega, con los campos del país de la isla. */
export function AddressForm({
  onSave,
  embedded = false,
  initial,
  onCancel,
  note,
}: AddressFormProps) {
  const { country, t } = useMarket();
  const fields = FIELDS[country];
  const id = useId();
  const [invalid, setInvalid] = useState<ReadonlySet<keyof Address>>(new Set());
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const address = Object.fromEntries(
      fields.map(({ name, clean }) => {
        const value = String(data.get(name) ?? "").trim();
        return [name, clean ? clean(value) : value];
      }),
    ) as Record<(typeof fields)[number]["name"], string>;

    const failed = fields
      .filter(
        ({ name, error, pattern = /./ }) =>
          error !== undefined && !pattern.test(address[name]),
      )
      .map(({ name }) => name);
    setSaveError(null);
    if (failed.length > 0) return reject(form, failed);
    setInvalid(new Set());
    setSaving(true);
    try {
      await onSave(address);
    } catch (error) {
      explain(error, form);
    }
    setSaving(false);
  }

  /** Marca los campos y lleva al primero. */
  function reject(form: HTMLFormElement, names: (keyof Address)[]) {
    setInvalid(new Set(names));
    form.querySelector<HTMLInputElement>(`[name="${names[0]}"]`)?.focus();
  }

  function explain(error: unknown, form: HTMLFormElement) {
    logError("Save address", error);
    const { kind, reason, fields: rejected } = toAppError(error);
    const paths = rejected.map(({ field }) => field);
    // Los opcionales no tienen mensaje propio.
    const names = fields
      .filter(({ name, error }) => error && paths.includes(serverField(name)))
      .map(({ name }) => name);
    if (names.length > 0) return reject(form, names);
    setSaveError(
      reason === ErrorReason.PURCHASE_SHIPPED
        ? t.address.shipped
        : `${t.address.saveError} ${failureText(kind, country)}`,
    );
  }

  function clearError(name: keyof Address) {
    if (!invalid.has(name)) return;
    setInvalid(new Set([...invalid].filter((other) => other !== name)));
  }

  return (
    <form
      noValidate
      onSubmit={submit}
      aria-labelledby={embedded ? undefined : `${id}-title`}
      className={cn(
        "flex flex-col gap-5",
        !embedded && "border-t border-cybm-border pt-7",
      )}
    >
      {!embedded && (
        <h3 id={`${id}-title`} className="text-lg leading-6 font-[650]">
          {t.address.question}
        </h3>
      )}
      <div className="grid grid-cols-2 items-start gap-4 max-[640px]:grid-cols-1">
        {fields.map(
          ({ name, label, error, clean, pattern, wide, ...input }) => {
            const failed = invalid.has(name);
            const inputId = `${id}-${name}`;
            return (
              <Field
                key={name}
                data-invalid={failed}
                className={cn("gap-1.5", wide && "col-span-full")}
              >
                <FieldLabel
                  htmlFor={inputId}
                  className="text-[15px] leading-[21px] font-semibold"
                >
                  {label}
                </FieldLabel>
                <Input
                  id={inputId}
                  name={name}
                  required={error !== undefined}
                  defaultValue={initial?.[name]}
                  aria-invalid={failed}
                  aria-describedby={failed ? `${inputId}-error` : undefined}
                  onChange={() => clearError(name)}
                  className="h-12 rounded-cybm px-3.5 text-cybm-ink md:text-base"
                  {...input}
                />
                {failed && (
                  <FieldError
                    id={`${inputId}-error`}
                    className="text-[15px] leading-[21px]"
                  >
                    {error}
                  </FieldError>
                )}
              </Field>
            );
          },
        )}
      </div>
      <div className="flex flex-wrap gap-3 max-[640px]:*:flex-auto">
        <Button type="submit" size="xl" disabled={saving} className="px-6">
          {saving ? t.address.saving : t.address.save}
        </Button>
        {onCancel && (
          <Button type="button" size="xl" variant="ghost" onClick={onCancel}>
            {t.address.cancel}
          </Button>
        )}
      </div>
      {saveError && (
        <FieldError className="text-[15px] leading-[21px]">
          {saveError}
        </FieldError>
      )}
      {note && (
        <p className="text-[15px] leading-[21px] text-cybm-muted">{note}</p>
      )}
    </form>
  );
}
