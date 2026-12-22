import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

const TONES = {
  neutral: "bg-cybm-mist text-cybm-ink",
  success: "bg-cybm-success-soft text-cybm-success",
  danger: "bg-cybm-danger-soft text-cybm-danger",
};

export type StripTone = keyof typeof TONES;

interface StatusStripProps {
  icon: LucideIcon;
  tone: StripTone;
  children: ReactNode;
}

/** Franja de estado: siempre icono y texto, nunca solo color. */
export function StatusStrip({ icon: Icon, tone, children }: StatusStripProps) {
  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-cybm px-3.5 py-[11px] text-base leading-[22px] font-semibold",
        TONES[tone],
      )}
    >
      <Icon
        aria-hidden="true"
        className="mt-px size-5 shrink-0"
        strokeWidth={1.7}
      />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
