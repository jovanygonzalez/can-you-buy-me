import { useEffect, useState, type FormEvent } from "react";

import {
  AccountSection,
  SavedValue,
} from "@/components/account/account-section";
import { AliasField } from "@/components/login/alias-field";
import { Button } from "@/components/ui/button";
import {
  SAVE_ERROR,
  bidderNumber,
  canSave,
  checkAlias,
  loadAlias,
  saveAlias,
} from "@/lib/alias";

/** Nombre público en el historial de pujas. */
export function AliasSection() {
  const [number] = useState(bidderNumber);
  // Sin alias se puja con el número; null mientras no responde el servidor.
  const [alias, setAlias] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    loadAlias().then(setAlias, (reason: unknown) => {
      console.error("Could not load account", reason);
      setFailed(true);
    });
  }, []);

  return (
    <AccountSection
      title="Tu nombre en las pujas"
      description="Así te ven los demás."
      form={(close) => (
        <AliasEditor
          initial={alias ?? ""}
          onCancel={close}
          onSaved={(next) => {
            setAlias(next);
            close();
          }}
        />
      )}
    >
      {(edit) =>
        alias === null ? (
          <p role="status" className="leading-[25px] text-cybm-muted">
            {failed
              ? "No pudimos cargar tu alias. Vuelve a cargar la página."
              : "Cargando…"}
          </p>
        ) : (
          <SavedValue
            title={alias || `Postor ${number}`}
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
            {alias ? `Eres el postor ${number}` : "Pujas con tu número"}
            <a
              href="/postor"
              className="block w-fit py-2.5 font-semibold text-cybm-ink underline underline-offset-4 hover:text-cybm-muted"
            >
              Ver mi perfil público
            </a>
          </SavedValue>
        )
      }
    </AccountSection>
  );
}

function AliasEditor({
  initial,
  onSaved,
  onCancel,
}: {
  initial: string;
  onSaved: (alias: string) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [taken, setTaken] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const status = checkAlias(draft, [], taken);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSave(status) || saving) return;
    setSaving(true);
    setError(null);
    try {
      if (await saveAlias(draft)) return onSaved(draft);
      const lower = draft.toLowerCase();
      setTaken((known) => [...known, lower]);
    } catch (reason) {
      console.error("Could not save alias", reason);
      setError(SAVE_ERROR);
    }
    setSaving(false);
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-2">
      <AliasField
        value={draft}
        status={status}
        error={error}
        onChange={(next) => {
          setDraft(next);
          setError(null);
        }}
      />
      <div className="mt-2 flex flex-wrap gap-3 max-[640px]:*:flex-auto">
        <Button
          type="submit"
          size="xl"
          disabled={!canSave(status) || saving}
          className="px-6"
        >
          {saving ? "Guardando…" : "Guardar alias"}
        </Button>
        <Button type="button" size="xl" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
