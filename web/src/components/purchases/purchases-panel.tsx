import { useState, type ReactNode } from "react";

import { ActivePurchase } from "@/components/purchases/active-purchase";
import { DeliveredPurchase } from "@/components/purchases/delivered-purchase";
import {
  DEFAULT_STAGE,
  PURCHASE_STAGES,
  activePurchase,
  deliveredPurchases,
  type Address,
} from "@/lib/mock/purchases";
import { readParam } from "@/lib/url-param";
import { useRequireSession } from "@/lib/use-session";

/**
 * Isla de /account/compras. Se monta con client:only: son datos privados de
 * cada usuario y no deben quedar en el HTML estático. Sin sesión lleva a entrar.
 */
export default function PurchasesPanel() {
  const signedIn = useRequireSession();
  const [stage, setStage] = useState(() =>
    readParam("etapa", PURCHASE_STAGES, DEFAULT_STAGE),
  );
  const [address, setAddress] = useState(activePurchase.address);

  function saveAddress(next: Address) {
    setAddress(next);
    if (stage === "falta-direccion") setStage("pago-en-proceso");
  }

  if (!signedIn) return null;

  return (
    <>
      <Section title={stage === "entregada" ? "Recién llegada" : "En curso"}>
        <ActivePurchase
          purchase={activePurchase}
          stage={stage}
          address={address}
          onSaveAddress={saveAddress}
        />
      </Section>
      <Section title="Entregadas">
        {deliveredPurchases.map((purchase) => (
          <DeliveredPurchase key={purchase.lot} purchase={purchase} />
        ))}
      </Section>
    </>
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
