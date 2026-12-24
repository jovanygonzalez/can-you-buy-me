import { Clock, TrendingUp, Undo2, type LucideIcon } from "lucide-react";

import { SECTION_HEADING } from "@/components/piece/heading";
import type { Habit } from "@/lib/mock/profiles";

const ICONS: Record<Habit["kind"], LucideIcon> = {
  timing: Clock,
  raise: TrendingUp,
  reply: Undo2,
};

/** Cómo puja: pistas para competir contra esta persona. */
export function Habits({ name, habits }: { name: string; habits: Habit[] }) {
  return (
    <section aria-labelledby="estilo" className="flex flex-col gap-8">
      <h2 id="estilo" className={SECTION_HEADING}>
        Cómo puja {name}
      </h2>
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,280px),1fr))] gap-x-6 gap-y-7">
        {habits.map(({ kind, title, detail }) => {
          const Icon = ICONS[kind];
          return (
            <li key={kind} className="flex gap-3.5">
              <Icon
                aria-hidden="true"
                className="size-7 shrink-0"
                strokeWidth={1.6}
              />
              <div className="flex flex-col gap-1">
                <h3 className="text-lg leading-6 font-semibold">{title}</h3>
                <p className="leading-[25px] text-cybm-muted">{detail}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
