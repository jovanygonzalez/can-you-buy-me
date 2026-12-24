import { useMarket } from "@/components/market-context";
import { Button } from "@/components/ui/button";

interface InlineErrorProps {
  text: string;
  onRetry: () => void;
}

/** Falló un solo dato dentro de una sección que sigue funcionando. */
export function InlineError({ text, onRetry }: InlineErrorProps) {
  const { t } = useMarket();
  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p className="min-w-0 flex-[1_1_220px] leading-[25px] text-cybm-muted">
        {text}
      </p>
      <Button
        variant="outline"
        onClick={onRetry}
        className="rounded-cybm text-base font-semibold"
      >
        {t.failure.retry}
      </Button>
    </div>
  );
}
