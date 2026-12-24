import { useCallback, useEffect, useState, type FormEvent } from "react";

import {
  AccountSection,
  SavedValue,
} from "@/components/account/account-section";
import { InlineError } from "@/components/errors/inline-error";
import { AliasField } from "@/components/login/alias-field";
import { Button } from "@/components/ui/button";
import {
  aliasSaveError,
  bidderNumber,
  canSave,
  checkAlias,
  loadAlias,
  saveAlias,
} from "@/lib/alias";
import { logError } from "@/lib/grpc/errors";

/** Nombre público en el historial de pujas. */
export function AliasSection() {
  const [number] = useState(bidderNumber);
  // Sin alias se puja con el número; null mientras no responde el servidor.
  const [alias, setAlias] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const load = useCallback(() => {
    loadAlias()
      .then(
        (saved) => {
          setAlias(saved);
          setFailed(false);
        },
        (reason: unknown) => {
          logError("GetAccount", reason);
          setFailed(true);
        },
      )
      .finally(() => setRetrying(false));
  }, []);
  useEffect(load, [load]);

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
        failed ? (
          <InlineError
            title="No pudimos cargar tu alias"
            body="Tu alias guardado no cambió."
            retrying={retrying}
            onRetry={() => {
              setRetrying(true);
              load();
            }}
          />
        ) : alias === null ? (
          <p role="status" className="leading-[25px] text-cybm-muted">
            Cargando…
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
      logError("SetAlias", reason);
      setError(aliasSaveError(reason));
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
