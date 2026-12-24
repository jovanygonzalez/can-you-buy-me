import { ErrorArt } from "@/components/errors/error-art";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface SectionErrorProps {
  title: string;
  body: string;
  onRetry?: () => void;
}

/** Falló una parte de la página; el resto sigue funcionando. */
export function SectionError({ title, body, onRetry }: SectionErrorProps) {
  return (
    <section
      role="alert"
      className="flex flex-wrap-reverse items-end gap-x-10 overflow-hidden rounded-cybm-media bg-cybm-mist px-10 max-[740px]:px-6"
    >
      <div className="flex min-w-0 flex-[1_1_300px] flex-col items-start gap-6 self-center py-10">
        <div className="flex flex-col gap-2">
          <h2 className="text-[29px] leading-[1.15] font-[650] tracking-[-0.02em] text-balance">
            {title}
          </h2>
          <p className="leading-[25px] text-pretty text-cybm-muted">{body}</p>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className={cn(buttonVariants({ size: "xl" }), "cursor-pointer px-6")}
        >
          Intentar de nuevo
        </button>
      </div>
      <div className="min-w-0 flex-[0_1_320px] pt-6">
        <ErrorArt kind="offline" />
      </div>
    </section>
  );
}
