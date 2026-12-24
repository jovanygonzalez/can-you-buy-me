import { useMemo, useState } from "react";

import { AccountMain } from "@/components/account/account-main";
import {
  AccountSection,
  SavedValue,
} from "@/components/account/account-section";
import { AddressSection } from "@/components/account/address-section";
import { AliasSection } from "@/components/account/alias-section";
import { CardSection } from "@/components/account/card-section";
import { CurrentPurchase } from "@/components/account/current-purchase";
import { VisibilitySection } from "@/components/account/visibility-section";
import { ErrorBoundary } from "@/components/errors/error-boundary";
import { SessionEnded } from "@/components/errors/session-ended";
import { Button } from "@/components/ui/button";
import { useAddress, type Address, type SavedAddress } from "@/lib/address";
import { clearSession, getEmail, getProvider } from "@/lib/auth";
import { SUPPORT_EMAIL, supportHref } from "@/lib/contact";
import { defaultCountry } from "@/lib/market";
import {
  ACCOUNT_VIEWS,
  EMAIL,
  initialAccount,
  type AccountView,
} from "@/lib/mock/account";
import { DEFAULT_STAGE, samplePurchase } from "@/lib/mock/purchases";
import {
  PURCHASE_STAGES,
  usePurchases,
  type Purchase,
  type PurchasePieces,
} from "@/lib/purchases";
import { isSimulated, readParam } from "@/lib/url-param";
import { useRequireSession } from "@/lib/use-session";

/**
 * Isla de /account. Se monta con client:only: son datos privados y no deben
 * quedar en el HTML estático. Pone su propio <main>, porque una sesión vencida
 * reemplaza la página entera. Sin sesión lleva a entrar. En desarrollo,
 * `?cuenta=` y `?etapa=` muestran datos de ejemplo.
 */
export default function AccountPanel({ pieces }: { pieces: PurchasePieces }) {
  const session = useRequireSession();
  if (session !== null && session !== "in") {
    return <SessionEnded lost={session} />;
  }
  return (
    <AccountMain>
      <ErrorBoundary>
        {session &&
          (isSimulated("cuenta") || isSimulated("etapa") ? (
            <SampleAccount />
          ) : (
            <MyAccount pieces={pieces} />
          ))}
      </ErrorBoundary>
    </AccountMain>
  );
}

function MyAccount({ pieces }: { pieces: PurchasePieces }) {
  const { purchases } = usePurchases(pieces);
  // Esta página está en español y usa la dirección de México. La de Brasil se
  // pide en su subasta.
  const address = useAddress(defaultCountry);
  return (
    <AccountSections
      address={address}
      purchase={purchases?.find(({ stage }) => stage !== "entregada")}
    />
  );
}

function SampleAccount() {
  const [view] = useState(() => readParam("cuenta", ACCOUNT_VIEWS, "lista"));
  const [stage] = useState(() =>
    readParam("etapa", PURCHASE_STAGES, DEFAULT_STAGE),
  );
  const [address, setAddress] = useState<Address | null>(
    () => initialAccount(view).address,
  );
  const purchase = useMemo(() => samplePurchase(stage), [stage]);
  return (
    <AccountSections
      view={view}
      address={{
        address,
        failure: null,
        retrying: false,
        retry: () => {},
        save: async (next) => setAddress(next),
      }}
      purchase={
        view !== "nueva" && stage !== "entregada" ? purchase : undefined
      }
      purchaseHref={`/account/compras?etapa=${stage}`}
    />
  );
}

interface AccountSectionsProps {
  /** La tarjeta sigue siendo de ejemplo: falta conectar Stripe. */
  view?: AccountView;
  address: SavedAddress;
  /** La más reciente que no ha llegado. */
  purchase: Purchase | undefined;
  purchaseHref?: string;
}

function AccountSections({
  view = "lista",
  address,
  purchase,
  purchaseHref,
}: AccountSectionsProps) {
  const [card, setCard] = useState(() => initialAccount(view).card);

  return (
    <>
      {card.status === "none" && (
        <p className="-mt-8 text-[17px] leading-6 text-cybm-muted">
          Para pujar solo te falta una tarjeta.
        </p>
      )}
      {purchase && <CurrentPurchase purchase={purchase} href={purchaseHref} />}
      <div>
        <CardSection card={card} onChange={setCard} />
        <AddressSection {...address} />
        <AliasSection />
        <VisibilitySection />
        <AccountSection
          title="Correo y acceso"
          description="Aquí te avisamos si ganas, del cobro y del envío."
        >
          {() => (
            <SavedValue
              title={getEmail() ?? EMAIL}
              action={
                <Button
                  variant="outline"
                  onClick={clearSession}
                  className="rounded-cybm text-base font-semibold"
                >
                  Cerrar sesión
                </Button>
              }
            >
              Entras con {getProvider() === "apple" ? "Apple" : "Google"}
            </SavedValue>
          )}
        </AccountSection>
        <p className="border-t border-cybm-border pt-8 leading-[25px] text-cybm-muted">
          ¿Necesitas ayuda o quieres eliminar tu cuenta? Escríbenos a{" "}
          <a
            href={supportHref()}
            className="text-cybm-ink underline underline-offset-4 hover:text-cybm-muted"
          >
            {SUPPORT_EMAIL}
          </a>
        </p>
      </div>
    </>
  );
}
