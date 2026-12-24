import { useState, type ReactNode } from "react";

import { ErrorBoundary } from "@/components/errors/error-boundary";
import { SectionError } from "@/components/errors/section-error";
import { SessionEnded } from "@/components/errors/session-ended";
import { ActivePurchase } from "@/components/purchases/active-purchase";
import { DeliveredPurchase } from "@/components/purchases/delivered-purchase";
import { PurchasesMain } from "@/components/purchases/purchases-main";
import { buttonVariants } from "@/components/ui/button";
import type { Address } from "@/lib/address";
import { useRetryOnReconnect } from "@/lib/connection";
import { failureText } from "@/lib/messages";
import {
  DEFAULT_STAGE,
  deliveredPurchases,
  samplePurchase,
} from "@/lib/mock/purchases";
import {
  PURCHASE_STAGES,
  usePurchases,
  type PurchasePieces,
} from "@/lib/purchases";
import { isSimulated, readParam } from "@/lib/url-param";
import { useRequireSession } from "@/lib/use-session";
import { cn } from "@/lib/utils";

/**
 * Isla de /account/compras. Se monta con client:only: son datos privados de
 * cada usuario y no deben quedar en el HTML estático. Pone su propio <main>,
 * porque una sesión vencida reemplaza la página entera. Sin sesión lleva a entrar.
 * En desarrollo, `?etapa=` muestra compras de ejemplo.
 */
export default function PurchasesPanel({ pieces }: { pieces: PurchasePieces }) {
  const session = useRequireSession();
  if (session !== null && session !== "in") {
    return <SessionEnded lost={session} />;
  }
  return (
    <PurchasesMain>
      <ErrorBoundary>
        {session &&
          (isSimulated("etapa") ? (
            <SamplePurchases />
          ) : (
            <MyPurchases pieces={pieces} />
          ))}
      </ErrorBoundary>
    </PurchasesMain>
  );
}

function MyPurchases({ pieces }: { pieces: PurchasePieces }) {
  const { purchases, failure, retry, saveAddress } = usePurchases(pieces);
  useRetryOnReconnect(failure === "offline", retry);

  if (failure) {
    return (
      <SectionError
        kind={failure === "offline" ? "offline" : "serverError"}
        title="No pudimos cargar tus compras"
        body={`${failureText(failure)} Tus compras siguen guardadas.`}
        onRetry={retry}
      />
    );
  }
  if (!purchases) {
    return (
      <p role="status" className="text-[17px] leading-[25px] text-cybm-muted">
        Cargando tus compras…
      </p>
    );
  }
  if (purchases.length === 0) {
    return (
      <Message
        title="Todavía no has ganado ninguna pieza"
        action={
          <a
            href="/drops"
            className={cn(buttonVariants({ size: "xl" }), "px-6")}
          >
            Ver subastas
          </a>
        }
      >
        Cuando ganes, aquí verás el pago y el envío.
      </Message>
    );
  }

  const active = purchases.filter(({ stage }) => stage !== "entregada");
  const delivered = purchases.filter(({ stage }) => stage === "entregada");
  return (
    <>
      {active.length > 0 && (
        <Section title="En curso">
          {active.map((purchase) => (
            <ActivePurchase
              key={purchase.auctionId}
              purchase={purchase}
              onSaveAddress={(address) => saveAddress(purchase, address)}
            />
          ))}
        </Section>
      )}
      {delivered.length > 0 && (
        <Section title="Entregadas">
          {delivered.map((purchase) => (
            <DeliveredPurchase key={purchase.auctionId} purchase={purchase} />
          ))}
        </Section>
      )}
    </>
  );
}

function SamplePurchases() {
  const [purchase, setPurchase] = useState(() =>
    samplePurchase(readParam("etapa", PURCHASE_STAGES, DEFAULT_STAGE)),
  );

  function saveAddress(address: Address) {
    setPurchase((current) => ({
      ...current,
      address,
      stage:
        current.stage === "falta-direccion" ? "pago-en-proceso" : current.stage,
    }));
  }

  return (
    <>
      <Section
        title={purchase.stage === "entregada" ? "Recién llegada" : "En curso"}
      >
        <ActivePurchase purchase={purchase} onSaveAddress={saveAddress} />
      </Section>
      <Section title="Entregadas">
        {deliveredPurchases.map((purchase) => (
          <DeliveredPurchase key={purchase.auctionId} purchase={purchase} />
        ))}
      </Section>
    </>
  );
}

function Message({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action: ReactNode;
}) {
  return (
    <section className="flex flex-col items-start gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-[22px] leading-7 font-[650] tracking-[-0.02em]">
          {title}
        </h2>
        <p className="text-[17px] leading-[25px] text-cybm-muted">{children}</p>
      </div>
      {action}
    </section>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-[18px]">
      <h2 className="text-[22px] leading-7 font-[650] tracking-[-0.02em]">
        {title}
      </h2>
      {children}
    </section>
  );
}
