import { Clock, TrendingUp, Undo2, type LucideIcon } from "lucide-react";

import { SECTION_HEADING } from "@/components/piece/heading";
import type { Habits as HabitsData } from "@/lib/profile";

interface Habit {
  icon: LucideIcon;
  title: string;
  detail: string;
}

function describe({
  lateWins,
  minimumRaises,
  quickReplySeconds,
}: HabitsData): Habit[] {
  const list: Habit[] = [];
  if (lateWins) {
    const { count, total } = lateWins;
    list.push({
      icon: Clock,
      title: "Espera al final",
      detail: `Ganó ${count === total ? "" : `${count} de `}sus ${total} piezas con una puja en los últimos dos minutos.`,
    });
  }
  if (minimumRaises) {
    const { count, total } = minimumRaises;
    list.push({
      icon: TrendingUp,
      title: "Sube de poco en poco",
      detail: `${count === total ? "Sus" : `${count} de sus`} ${total} pujas fueron por el monto mínimo.`,
    });
  }
  if (quickReplySeconds) {
    list.push({
      icon: Undo2,
      title: "Contesta rápido",
      detail: `Suele tardar ${quickReplySeconds} ${quickReplySeconds === 1 ? "segundo" : "segundos"} en volver a pujar.`,
    });
  }
  return list;
}

/** Cómo puja: pistas para competir contra esta persona. */
export function Habits({ name, habits }: { name: string; habits: HabitsData }) {
  const list = describe(habits);
  if (list.length === 0) return null;
  return (
    <section aria-labelledby="estilo" className="flex flex-col gap-8">
      <h2 id="estilo" className={SECTION_HEADING}>
        Cómo puja {name}
      </h2>
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,280px),1fr))] gap-x-6 gap-y-7">
        {list.map(({ icon: Icon, title, detail }) => (
          <li key={title} className="flex gap-3.5">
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
        ))}
      </ul>
    </section>
  );
}
