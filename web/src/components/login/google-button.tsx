import { useEffect, useRef } from "react";

import { renderGoogleButton } from "@/lib/providers/google";

interface GoogleButtonProps {
  disabled: boolean;
  onToken: (idToken: string) => void;
  onError: (error: unknown) => void;
}

/** Botón oficial de Google. Su alto se reserva para que la página no salte. */
export function GoogleButton({
  disabled,
  onToken,
  onError,
}: GoogleButtonProps) {
  const container = useRef<HTMLDivElement>(null);
  // Google se queda con la primera función que recibe: la ref le da la actual.
  const handlers = useRef({ onToken, onError });
  handlers.current = { onToken, onError };

  useEffect(() => {
    if (!container.current) return;
    renderGoogleButton(container.current, (idToken) =>
      handlers.current.onToken(idToken),
    ).catch((error: unknown) => handlers.current.onError(error));
  }, []);

  return (
    <div
      ref={container}
      inert={disabled}
      className="flex h-11 w-full items-center justify-center inert:opacity-50"
    />
  );
}
