import { CircleAlert, LoaderCircle } from "lucide-react";

import { useMarket } from "@/components/market-context";
import { Button } from "@/components/ui/button";

interface InlineErrorProps {
  /** Qué falló. */
  title: string;
  /** Qué pasa con lo que la persona ya tenía guardado. */
  body: string;
  /** Hay un reintento en curso. */
  retrying?: boolean;
  onRetry: () => void;
}

/** Falló un solo dato dentro de una sección que sigue funcionando. */
export function InlineError({
  title,
  body,
  retrying = false,
  onRetry,
}: InlineErrorProps) {
  const { t } = useMarket();
  return (
    <div
      role={retrying ? "status" : "alert"}
      className="flex flex-wrap items-start gap-x-4 gap-y-3"
    >
      <CircleAlert
        aria-hidden="true"
        className="size-7 shrink-0 text-cybm-danger"
        strokeWidth={1.6}
      />
      <div className="min-w-0 flex-[1_1_180px]">
        <h3 className="text-lg leading-7 font-semibold">{title}</h3>
        <p className="leading-[25px] text-pretty text-cybm-muted">{body}</p>
      </div>
      {/* aria-disabled y no disabled: el botón conserva el foco. */}
      <Button
        variant="outline"
        aria-disabled={retrying}
        onClick={retrying ? undefined : onRetry}
        className="rounded-cybm text-base font-semibold aria-disabled:cursor-default aria-disabled:border-cybm-border aria-disabled:bg-cybm-mist aria-disabled:text-cybm-muted max-[640px]:w-full"
      >
        {retrying && (
          <LoaderCircle
            aria-hidden="true"
            className="size-[18px] animate-spin motion-reduce:animate-none"
            strokeWidth={1.7}
          />
        )}
        {retrying ? t.failure.retrying : t.failure.retry}
      </Button>
    </div>
  );
}
