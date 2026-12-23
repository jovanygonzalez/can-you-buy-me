import { useEffect, useState, type FormEvent } from "react";

import { BidRow } from "@/components/live/bid-row";
import { AccessLayout, type AccessPhoto } from "@/components/login/access-layout";
import { AliasField } from "@/components/login/alias-field";
import { Button } from "@/components/ui/button";
import { isAuthenticated } from "@/lib/auth";
import {
  ALIAS_IDEAS,
  BIDDER_NUMBER,
  SUGGESTED_ALIAS,
  checkAlias,
  getAlias,
  saveAlias,
} from "@/lib/mock/session";
import { loginPath, readNext } from "@/lib/next-path";

/** Isla de /login/alias: el nombre público con el que se puja. */
export default function AliasForm({ photo }: { photo: AccessPhoto }) {
  const [signedIn] = useState(isAuthenticated);
  const [alias, setAlias] = useState(() => getAlias() ?? SUGGESTED_ALIAS);
  const status = checkAlias(alias);

  useEffect(() => {
    if (!signedIn) window.location.replace(loginPath(readNext()));
  }, [signedIn]);

  function finish(chosen: string) {
    saveAlias(chosen);
    window.location.replace(readNext().href);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (status === "free") finish(alias);
  }

  if (!signedIn) return null;

  return (
    <AccessLayout aside={<Preview alias={alias} photo={photo} />}>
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
            onChange={setAlias}
            describedBy="alias-regla"
          />
          <div
            role="group"
            aria-label="Ideas de alias"
            className="flex flex-wrap gap-2 pt-1"
          >
            {ALIAS_IDEAS.map((idea) => (
              <Button
                key={idea}
                type="button"
                variant="outline"
                onClick={() => setAlias(idea)}
                className="rounded-cybm px-3.5 text-[15px]"
              >
                {idea}
              </Button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Button type="submit" size="xl" disabled={status !== "free"}>
            Guardar alias
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => finish("")}
            className="text-[15px] font-semibold"
          >
            Seguir como Postor {BIDDER_NUMBER}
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
function Preview({ alias, photo }: { alias: string; photo: AccessPhoto }) {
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
            badge={alias ? alias.charAt(0).toUpperCase() : BIDDER_NUMBER}
            name={alias || `Postor ${BIDDER_NUMBER}`}
            time="Hace 1 min"
            amount={4300}
          />
          <BidRow badge="N" name="nopal_87" time="Hace 2 min" amount={4200} />
          <BidRow badge={118} name="Postor 118" time="Hace 5 min" amount={4100} />
        </ul>
      </section>
    </div>
  );
}
