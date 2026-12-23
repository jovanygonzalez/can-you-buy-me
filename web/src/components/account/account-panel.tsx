import { useEffect, useState } from "react";

import { AccountSection, SavedValue } from "@/components/account/account-section";
import { AddressSection } from "@/components/account/address-section";
import { AliasSection } from "@/components/account/alias-section";
import { CardSection } from "@/components/account/card-section";
import { CurrentPurchase } from "@/components/account/current-purchase";
import { Button } from "@/components/ui/button";
import {
  clearSession,
  getEmail,
  getProvider,
  isAuthenticated,
} from "@/lib/auth";
import { SUPPORT_EMAIL, supportHref } from "@/lib/contact";
import { ACCOUNT_VIEWS, EMAIL, initialAccount } from "@/lib/mock/account";
import {
  DEFAULT_STAGE,
  PURCHASE_STAGES,
  activePurchase,
} from "@/lib/mock/purchases";
import { loginPath } from "@/lib/next-path";
import { readParam } from "@/lib/url-param";

/**
 * Isla de /account. Se monta con client:only: son datos privados y no deben
 * quedar en el HTML estático. Sin sesión lleva a entrar.
 */
export default function AccountPanel() {
  const [signedIn] = useState(isAuthenticated);
  const [view] = useState(() => readParam("cuenta", ACCOUNT_VIEWS, "lista"));
  const [stage] = useState(() =>
    readParam("etapa", PURCHASE_STAGES, DEFAULT_STAGE),
  );
  const [{ card, address }, setAccount] = useState(() => initialAccount(view));

  useEffect(() => {
    if (!signedIn) {
      window.location.replace(loginPath(new URL(window.location.href)));
    }
  }, [signedIn]);

  function signOut() {
    clearSession();
    window.location.assign("/");
  }

  if (!signedIn) return null;

  return (
    <>
      {card.status === "none" && (
        <p className="-mt-8 text-[17px] leading-6 text-cybm-muted">
          Para pujar solo te falta una tarjeta.
        </p>
      )}
      {view !== "nueva" && stage !== "entregada" && (
        <CurrentPurchase purchase={activePurchase} stage={stage} />
      )}
      <div>
        <CardSection
          card={card}
          onSave={(next) => setAccount((saved) => ({ ...saved, card: next }))}
        />
        <AddressSection
          address={address}
          onSave={(next) => setAccount((saved) => ({ ...saved, address: next }))}
        />
        <AliasSection />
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
                  onClick={signOut}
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
