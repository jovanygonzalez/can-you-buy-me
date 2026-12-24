import { RefreshCw } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

import { SessionEnded } from "@/components/errors/session-ended";
import { BidRow } from "@/components/live/bid-row";
import {
  AccessLayout,
  type AccessPhoto,
} from "@/components/login/access-layout";
import { AliasField } from "@/components/login/alias-field";
import { Button } from "@/components/ui/button";
import {
  aliasSaveError,
  bidderNumber,
  canSave,
  checkAlias,
  isMockSession,
  loadAlias,
  saveAlias,
  suggestAliases,
} from "@/lib/alias";
import { isAuthenticated } from "@/lib/auth";
import { logError } from "@/lib/grpc/errors";
import { loginPath, readNext } from "@/lib/next-path";
import { useLostSession } from "@/lib/use-session";

/** Isla de /login/alias: el nombre público con el que se puja. */
export default function AliasForm({ photo }: { photo: AccessPhoto }) {
  const [signedIn] = useState(isAuthenticated);
  // Venció o borraron la cuenta con esta página abierta.
  const lost = useLostSession();
  const [number] = useState(bidderNumber);
  const [alias, setAlias] = useState("");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  // Todo lo sugerido y lo rechazado, para seguir diciendo si está disponible.
  const [free, setFree] = useState<string[]>([]);
  const [taken, setTaken] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const status = checkAlias(alias, free, taken);

  useEffect(() => {
    if (!signedIn) {
      window.location.replace(loginPath(readNext()));
      return;
    }
    let active = true;

    async function start() {
      // Si falla, se sigue: se puede escribir el alias o usar el número.
      const saved = await loadAlias().catch((reason: unknown) => {
        logError("GetAccount", reason);
        return "";
      });
      if (!active) return;
      // En desarrollo se puede volver a esta pantalla a cambiarlo.
      if (saved && !isMockSession()) {
        window.location.replace(readNext().href);
        return;
      }
      const ideas = await fetchIdeas();
      if (!active) return;
      // No pisa lo que la persona ya esté escribiendo.
      setAlias((typed) => typed || saved || ideas[0] || "");
    }

    void start();
    return () => {
      active = false;
    };
  }, [signedIn]);

  async function fetchIdeas(): Promise<string[]> {
    setLoading(true);
    try {
      const ideas = await suggestAliases();
      setSuggestions(ideas);
      setFree((known) => [...known, ...ideas]);
      return ideas;
    } catch (reason) {
      logError("SuggestAliases", reason);
      return [];
    } finally {
      setLoading(false);
    }
  }

  async function moreIdeas() {
    const ideas = await fetchIdeas();
    if (ideas[0]) change(ideas[0]);
  }

  function change(next: string) {
    setAlias(next);
    setError(null);
  }

  function leave() {
    window.location.replace(readNext().href);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSave(status) || saving) return;
    setSaving(true);
    setError(null);
    try {
      if (await saveAlias(alias)) return leave();
      const lower = alias.toLowerCase();
      setTaken((known) => [...known, lower]);
    } catch (reason) {
      logError("SetAlias", reason);
      setError(aliasSaveError(reason));
    }
    setSaving(false);
  }

  /** Sin alias puja con su número; una cuenta nueva no tiene nada que borrar. */
  function skip() {
    if (isMockSession()) void saveAlias("");
    leave();
  }

  if (!signedIn) return null;
  if (lost) {
    return (
      <div className="flex min-h-screen flex-col">
        <SessionEnded lost={lost} next={readNext()} />
      </div>
    );
  }

  return (
    <AccessLayout
      aside={<Preview alias={alias} number={number} photo={photo} />}
    >
      <form
        noValidate
        onSubmit={submit}
        className="m-auto flex w-full max-w-[360px] flex-col gap-7"
      >
        <div className="flex flex-col gap-3">
          <h1 className="text-[42px] leading-[47px] font-[650] tracking-[-0.02em] text-balance">
            Elige tu alias
          </h1>
          <p className="text-[17px] leading-6 text-cybm-muted">
            Es lo que ven los demás cuando pujas. Tu nombre y tu correo no se
            muestran.
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <AliasField
            value={alias}
            status={status}
            error={error}
            onChange={change}
            describedBy="alias-regla"
          />
          <div
            role="group"
            aria-label="Ideas de alias"
            className="flex flex-wrap gap-2 pt-1"
          >
            {/* La primera ya está en el campo al llegar. */}
            {suggestions.slice(1).map((idea) => (
              <Button
                key={idea}
                type="button"
                variant="outline"
                onClick={() => change(idea)}
                className="rounded-cybm px-3.5 text-[15px]"
              >
                {idea}
              </Button>
            ))}
            <Button
              type="button"
              variant="ghost"
              disabled={loading}
              onClick={() => void moreIdeas()}
              className="rounded-cybm px-3.5 text-[15px] font-semibold"
            >
              <RefreshCw aria-hidden="true" />
              {loading ? "Buscando ideas…" : "Otras ideas"}
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Button type="submit" size="xl" disabled={!canSave(status) || saving}>
            {saving ? "Guardando…" : "Guardar alias"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={skip}
            className="text-[15px] font-semibold"
          >
            Seguir como Postor {number}
          </Button>
        </div>

        <p id="alias-regla" className="text-sm leading-5 text-cybm-muted">
          Es único y puedes cambiarlo en tu cuenta. Evita usar tu nombre real.
        </p>
      </form>
    </AccessLayout>
  );
}

/** Cómo se verá el alias en el historial de pujas. */
function Preview({
  alias,
  number,
  photo,
}: {
  alias: string;
  number: number;
  photo: AccessPhoto;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 px-5 py-10">
      <img
        src={photo.src}
        alt={photo.alt}
        className="h-[260px] w-auto max-w-full object-contain"
      />
      <section className="w-full max-w-96 rounded-cybm-card bg-cybm-surface p-6 shadow-cybm-card">
        <h2 className="mb-2 text-lg leading-6 font-semibold">
          Así te ven los demás
        </h2>
        <ul className="flex flex-col gap-2">
          <BidRow
            mine
            badge={alias ? alias.charAt(0).toUpperCase() : number}
            name={alias || `Postor ${number}`}
            time="Hace 1 min"
            amount={4300}
          />
          <BidRow badge="N" name="nopal_87" time="Hace 2 min" amount={4200} />
          <BidRow
            badge={118}
            name="Postor 118"
            time="Hace 5 min"
            amount={4100}
          />
        </ul>
      </section>
    </div>
  );
}
