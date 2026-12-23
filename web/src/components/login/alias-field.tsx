import { CircleAlert, CircleCheck } from "lucide-react";

import { Input } from "@/components/ui/input";
import { checkAlias, type AliasStatus } from "@/lib/mock/session";
import { cn } from "@/lib/utils";

const STATUS_TEXT: Record<Exclude<AliasStatus, "empty">, string> = {
  free: "Disponible",
  taken: "Ya lo usa otra persona",
  invalid: "Usa de 3 a 20 letras, números o _",
};

interface AliasFieldProps {
  value: string;
  onChange: (alias: string) => void;
  /** id de un texto de ayuda que ya está en la página. */
  describedBy?: string;
}

/** Campo de alias con su estado. Lo usan /login/alias y /account. */
export function AliasField({ value, onChange, describedBy }: AliasFieldProps) {
  const status = checkAlias(value);
  const failed = status === "taken" || status === "invalid";
  return (
    <>
      <label
        htmlFor="alias"
        className="text-[15px] leading-[21px] font-semibold"
      >
        Alias
      </label>
      <Input
        id="alias"
        type="text"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={20}
        value={value}
        onChange={(event) => onChange(event.target.value.trim())}
        aria-invalid={failed}
        aria-describedby={
          describedBy ? `alias-estado ${describedBy}` : "alias-estado"
        }
        className="h-14 rounded-cybm px-4 text-lg font-semibold md:text-lg"
      />
      <div id="alias-estado" aria-live="polite" className="min-h-[21px]">
        {status !== "empty" && (
          <p
            className={cn(
              "flex items-center gap-2 text-[15px] leading-[21px] font-semibold",
              failed ? "text-cybm-danger" : "text-cybm-success",
            )}
          >
            {failed ? (
              <CircleAlert
                aria-hidden="true"
                className="size-5 shrink-0"
                strokeWidth={1.7}
              />
            ) : (
              <CircleCheck
                aria-hidden="true"
                className="size-5 shrink-0"
                strokeWidth={1.7}
              />
            )}
            {STATUS_TEXT[status]}
          </p>
        )}
      </div>
    </>
  );
}
