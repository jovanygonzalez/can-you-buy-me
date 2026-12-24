import { ChevronDown } from "lucide-react";
import { DropdownMenu } from "radix-ui";

import { MarketProvider, useMarket } from "@/components/market-context";
import { buttonVariants } from "@/components/ui/button";
import { clearSession, getEmail } from "@/lib/auth";
import type { Country } from "@/lib/market";
import { loginPath } from "@/lib/next-path";
import { useSession } from "@/lib/use-session";
import { cn } from "@/lib/utils";

const BUTTON = cn(
  buttonVariants({ variant: "outline" }),
  "rounded-cybm text-base font-semibold",
);

const ITEM =
  "flex min-h-11 cursor-pointer items-center rounded-cybm px-3 font-semibold outline-none data-highlighted:bg-cybm-mist";

/** Botón de sesión del encabezado: "Entrar" o el menú de la cuenta. */
export default function SessionMenu({ country }: { country: Country }) {
  return (
    <MarketProvider country={country}>
      <SessionButton />
    </MarketProvider>
  );
}

function SessionButton() {
  const { t } = useMarket();
  const session = useSession();

  // En el HTML no se sabe si hay sesión: se guarda el lugar del botón más ancho.
  if (session === "unknown") {
    return (
      <span aria-hidden="true" className={cn(BUTTON, "invisible pr-3 pl-4")}>
        {t.nav.account}
        <ChevronDown className="size-[18px]" />
      </span>
    );
  }
  if (session === "in") return <AccountMenu />;
  return (
    <a
      href={loginPath(new URL(window.location.href))}
      className={cn(BUTTON, "px-5")}
    >
      {t.nav.signIn}
    </a>
  );
}

function AccountMenu() {
  const { t } = useMarket();
  const email = getEmail();

  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger className={cn(BUTTON, "pr-3 pl-4")}>
        {t.nav.account}
        <ChevronDown aria-hidden="true" className="size-[18px]" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          collisionPadding={16}
          className="z-50 flex w-64 max-w-[calc(100vw-32px)] flex-col rounded-cybm-card border border-cybm-border bg-cybm-surface p-3 text-cybm-ink shadow-cybm-card outline-none"
        >
          {email && (
            <DropdownMenu.Label className="truncate px-3 pt-1 pb-2 text-[15px] leading-[21px] text-cybm-muted">
              {email}
            </DropdownMenu.Label>
          )}
          <DropdownMenu.Item asChild className={ITEM}>
            <a href="/account">{t.nav.account}</a>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild className={ITEM}>
            <a href="/account/compras">{t.nav.purchases}</a>
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-2 h-px bg-cybm-border" />
          <DropdownMenu.Item onSelect={clearSession} className={ITEM}>
            {t.nav.signOut}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
