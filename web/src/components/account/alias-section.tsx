import { useState, type FormEvent } from "react";

import { AccountSection, SavedValue } from "@/components/account/account-section";
import { AliasField } from "@/components/login/alias-field";
import { Button } from "@/components/ui/button";
import {
  BIDDER_NUMBER,
  checkAlias,
  getAlias,
  saveAlias,
} from "@/lib/mock/session";

/** Nombre público en el historial de pujas. */
export function AliasSection() {
  // Sin alias se puja con el número.
  const [alias, setAlias] = useState(() => getAlias() ?? "");

  return (
    <AccountSection
      title="Tu nombre en las pujas"
      description="Es lo único que ven los demás."
      form={(close) => (
        <AliasEditor
          initial={alias}
          onCancel={close}
          onSave={(next) => {
            saveAlias(next);
            setAlias(next);
            close();
          }}
        />
      )}
    >
      {(edit) => (
        <SavedValue
          title={alias || `Postor ${BIDDER_NUMBER}`}
          action={
            <Button
              variant="outline"
              onClick={edit}
              className="rounded-cybm text-base font-semibold"
            >
              {alias ? "Cambiar alias" : "Elegir alias"}
            </Button>
          }
        >
          {alias ? `Eres el postor ${BIDDER_NUMBER}` : "Pujas con tu número"}
        </SavedValue>
      )}
    </AccountSection>
  );
}

function AliasEditor({
  initial,
  onSave,
  onCancel,
}: {
  initial: string;
  onSave: (alias: string) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const free = checkAlias(draft) === "free";

  function submit(event: FormEvent) {
    event.preventDefault();
    if (free) onSave(draft);
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-2">
      <AliasField value={draft} onChange={setDraft} />
      <div className="mt-2 flex flex-wrap gap-3 max-[640px]:*:flex-auto">
        <Button type="submit" size="xl" disabled={!free} className="px-6">
          Guardar alias
        </Button>
        <Button type="button" size="xl" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
