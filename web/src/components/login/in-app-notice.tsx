import { useState } from "react";

import { Button } from "@/components/ui/button";

/** Sustituye al botón de Google dentro de Instagram, Facebook o TikTok. */
export function InAppNotice() {
  const [copy, setCopy] = useState<"idle" | "done" | "failed">("idle");
  // Incluye la pieza y el monto de la puja.
  const link = window.location.href;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setCopy("done");
    } catch {
      setCopy("failed");
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-cybm bg-cybm-mist p-4">
      <p className="text-[15px] leading-[21px]">
        Google no permite entrar desde esta app. Copia el enlace y ábrelo en
        Safari o Chrome.
      </p>
      <Button
        variant="outline"
        onClick={() => void copyLink()}
        className="w-full rounded-full text-[15px] font-semibold"
      >
        {copy === "done" ? "Enlace copiado" : "Copiar enlace"}
      </Button>
      <span role="status" className="sr-only">
        {copy === "done" && "Enlace copiado"}
      </span>
      {copy === "failed" && (
        <input
          readOnly
          autoFocus
          value={link}
          aria-label="Enlace para copiar"
          onFocus={(event) => event.currentTarget.select()}
          className="h-11 w-full rounded-cybm border border-cybm-border bg-cybm-surface px-3 text-base"
        />
      )}
    </div>
  );
}
