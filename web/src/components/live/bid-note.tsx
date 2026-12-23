import { cn } from "@/lib/utils";

const TONES = {
  muted: "text-cybm-muted",
  success: "font-semibold text-cybm-success",
  danger: "text-cybm-danger",
};

export interface Note {
  text: string;
  tone: keyof typeof TONES;
}

/** Línea de apoyo bajo el botón principal; sin nota no ocupa espacio. */
export function BidNote({ id, note }: { id?: string; note: Note | null }) {
  return (
    <p
      id={id}
      role="status"
      className={cn(
        "text-center text-[15px] leading-[21px] empty:hidden",
        note && TONES[note.tone],
      )}
    >
      {note?.text}
    </p>
  );
}
