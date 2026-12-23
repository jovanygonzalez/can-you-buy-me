import { useId, useState, type FormEvent, type HTMLAttributes } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { Address } from "@/lib/mock/purchases";

interface FieldSpec {
  name: keyof Address;
  label: string;
  autoComplete: string;
  placeholder?: string;
  type?: "text" | "tel";
  inputMode?: HTMLAttributes<HTMLInputElement>["inputMode"];
  /** Mensaje si está vacío o no cumple. */
  error: string;
}

const FIELDS: FieldSpec[] = [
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
    error: "Escribe un teléfono de 10 dígitos",
  },
  {
    name: "street",
    label: "Calle y número",
    autoComplete: "street-address",
    placeholder: "Con número interior, si tiene",
    error: "Escribe la calle y el número",
  },
  {
    name: "neighborhood",
    label: "Colonia",
    autoComplete: "address-level3",
    error: "Escribe la colonia",
  },
  {
    name: "postalCode",
    label: "Código postal",
    autoComplete: "postal-code",
    placeholder: "5 dígitos",
    inputMode: "numeric",
    error: "Escribe un código postal de 5 dígitos",
  },
  {
    name: "city",
    label: "Ciudad y estado",
    autoComplete: "address-level2",
    error: "Escribe la ciudad y el estado",
  },
];

/** Quita espacios y guiones; el autocompletado suele agregar la lada +52. */
function normalize(name: keyof Address, value: string): string {
  if (name !== "phone") return value.trim();
  const digits = value.replace(/[\s()+.-]/g, "");
  return digits.length === 12 ? digits.replace(/^52/, "") : digits;
}

function isValid(name: keyof Address, value: string): boolean {
  if (name === "phone") return /^\d{10}$/.test(value);
  if (name === "postalCode") return /^\d{5}$/.test(value);
  return value !== "";
}

export function AddressForm({ onSave }: { onSave: (address: Address) => void }) {
  const id = useId();
  const [invalid, setInvalid] = useState<ReadonlySet<keyof Address>>(new Set());

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const address = Object.fromEntries(
      FIELDS.map(({ name }) => [
        name,
        normalize(name, String(data.get(name) ?? "")),
      ]),
    ) as Record<keyof Address, string>;

    const failed = FIELDS.map(({ name }) => name).filter(
      (name) => !isValid(name, address[name]),
    );
    setInvalid(new Set(failed));
    if (failed.length === 0) {
      onSave(address);
      return;
    }
    form.querySelector<HTMLInputElement>(`[name="${failed[0]}"]`)?.focus();
  }

  function clearError(name: keyof Address) {
    if (!invalid.has(name)) return;
    setInvalid(new Set([...invalid].filter((other) => other !== name)));
  }

  return (
    <form
      noValidate
      onSubmit={submit}
      aria-labelledby={`${id}-title`}
      className="flex flex-col gap-5 border-t border-cybm-border pt-7"
    >
      <h3 id={`${id}-title`} className="text-lg leading-6 font-[650]">
        ¿A dónde la enviamos?
      </h3>
      <div className="grid grid-cols-2 items-start gap-4 max-[640px]:grid-cols-1">
        {FIELDS.map(({ name, label, error, ...input }) => {
          const failed = invalid.has(name);
          const inputId = `${id}-${name}`;
          return (
            <Field key={name} data-invalid={failed} className="gap-1.5">
              <FieldLabel
                htmlFor={inputId}
                className="text-[15px] leading-[21px] font-semibold"
              >
                {label}
              </FieldLabel>
              <Input
                id={inputId}
                name={name}
                required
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
        })}
      </div>
      <Button type="submit" size="xl" className="self-start px-6">
        Guardar dirección
      </Button>
    </form>
  );
}
