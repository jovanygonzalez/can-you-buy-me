import type { LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

interface AccountSectionProps {
  title: string;
  description: string;
  /** Lo guardado; recibe cómo abrir el formulario. */
  children: (edit: () => void) => ReactNode;
  /** Formulario; recibe cómo cerrarlo. Sin él, la sección no se edita. */
  form?: (close: () => void) => ReactNode;
}

/** Fila de Mi cuenta: el dato guardado se cambia por su formulario ahí mismo. */
export function AccountSection({
  title,
  description,
  children,
  form,
}: AccountSectionProps) {
  const [editing, setEditing] = useState(false);

  // El botón pulsado desaparece: el foco pasa al formulario y luego regresa.
  const content = useRef<HTMLDivElement>(null);
  const wasEditing = useRef(editing);
  useEffect(() => {
    if (wasEditing.current === editing) return;
    wasEditing.current = editing;
    content.current
      ?.querySelector<HTMLElement>(editing ? "input" : "button")
      ?.focus();
  }, [editing]);

  return (
    <section className="flex gap-x-16 gap-y-5 border-t border-cybm-border py-8 max-[900px]:flex-col">
      <div className="flex w-[260px] shrink-0 flex-col gap-1.5 max-[900px]:w-full">
        <h2 className="text-[22px] leading-7 font-[650] tracking-[-0.02em]">
          {title}
        </h2>
        <p className="leading-[25px] text-pretty text-cybm-muted">
          {description}
        </p>
      </div>
      <div ref={content} className="min-w-0 flex-1">
        {editing && form
          ? form(() => setEditing(false))
          : children(() => setEditing(true))}
      </div>
    </section>
  );
}

interface SavedValueProps {
  icon?: LucideIcon;
  title: ReactNode;
  children: ReactNode;
  action?: ReactNode;
}

/** Dato guardado, con su botón a la derecha si se puede cambiar. */
export function SavedValue({
  icon: Icon,
  title,
  children,
  action,
}: SavedValueProps) {
  return (
    <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
      {Icon && (
        <Icon
          aria-hidden="true"
          className="size-7 shrink-0"
          strokeWidth={1.6}
        />
      )}
      <div className="min-w-0 flex-[1_1_180px] wrap-anywhere">
        <h3 className="text-lg leading-7 font-semibold">{title}</h3>
        <div className="leading-[25px] text-cybm-muted">{children}</div>
      </div>
      {action}
    </div>
  );
}
