import { buttonVariants } from "@/components/ui/button";

interface EmptyStateProps {
  title: string;
  body: string;
  action?: { label: string; href: string };
  media?: { src: string; alt: string };
}

/** Lo que muestra una lista sin contenido, sobre todo entre un drop y otro. */
export function EmptyState({ title, body, action, media }: EmptyStateProps) {
  return (
    <section className="flex flex-col items-start gap-6 rounded-cybm-media bg-cybm-mist p-10 max-[900px]:p-6">
      {media && <img src={media.src} alt={media.alt} className="size-16" />}
      <div className="flex max-w-[480px] flex-col gap-2">
        <h2 className="text-[29px] leading-[1.15] font-[650] tracking-[-0.02em] text-balance">
          {title}
        </h2>
        <p className="leading-[25px] text-pretty text-cybm-muted">{body}</p>
      </div>
      {action && (
        <a href={action.href} className={buttonVariants({ size: "xl" })}>
          {action.label}
        </a>
      )}
    </section>
  );
}
