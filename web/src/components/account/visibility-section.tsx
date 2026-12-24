import { AccountSection } from "@/components/account/account-section";
import { InlineError } from "@/components/errors/inline-error";
import { failureText } from "@/lib/messages";
import { useProfileVisibility } from "@/lib/profile-visibility";

const TITLE = "Quién ve tu perfil";

const OPTIONS = [
  {
    isPrivate: false,
    title: "Todos",
    detail: "Ven tu colección, lo que pagaste y cómo pujas.",
  },
  {
    isPrivate: true,
    title: "Solo tú",
    detail: "Los demás ven tu nombre y que tu colección es privada.",
  },
];

/** Perfil público o privado. Se guarda al elegir, sin otro botón. */
export function VisibilitySection() {
  const { isPrivate, failed, retrying, retry, saving, choose } =
    useProfileVisibility();

  return (
    <AccountSection
      title={TITLE}
      description="Tus piezas ganadas y cómo pujas."
    >
      {() =>
        failed ? (
          <InlineError
            title="No pudimos cargar quién ve tu perfil"
            body="Lo que elegiste no cambió."
            retrying={retrying}
            onRetry={retry}
          />
        ) : isPrivate === null ? (
          <p role="status" className="leading-[25px] text-cybm-muted">
            Cargando…
          </p>
        ) : (
          <>
            {/* No se desactiva al guardar, para no perder el foco. */}
            <fieldset
              aria-busy={saving.status === "saving"}
              className="flex min-w-0 flex-col gap-3"
            >
              <legend className="sr-only">{TITLE}</legend>
              {OPTIONS.map((option) => (
                <label
                  key={option.title}
                  className="flex cursor-pointer gap-3.5 rounded-cybm px-4.5 py-4 inset-ring inset-ring-cybm-border hover:bg-cybm-mist has-checked:inset-ring-2 has-checked:inset-ring-cybm-ink has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-cybm-ink"
                >
                  <input
                    type="radio"
                    name="profile-visibility"
                    checked={isPrivate === option.isPrivate}
                    onChange={() => void choose(option.isPrivate)}
                    className="mt-0.5 size-5 shrink-0 cursor-pointer accent-cybm-ink outline-none"
                  />
                  <span className="flex flex-col gap-0.5">
                    <span className="text-lg leading-6 font-semibold">
                      {option.title}
                    </span>
                    <span className="leading-[25px] text-cybm-muted">
                      {option.detail}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
            {saving.status === "failed" && (
              <p
                role="alert"
                className="mt-4 leading-[25px] text-pretty text-cybm-danger"
              >
                No pudimos guardar el cambio. {failureText(saving.kind)}
              </p>
            )}
            <p className="mt-4 leading-[25px] text-pretty text-cybm-muted">
              En cada subasta siguen apareciendo tu nombre, tus pujas y si
              ganaste.
            </p>
            <div className="flex flex-wrap items-center justify-between gap-x-6 leading-[25px]">
              <a
                href="/postor"
                className="inline-block py-2.5 font-semibold underline underline-offset-4 hover:text-cybm-muted"
              >
                Ver mi perfil
              </a>
              <span role="status" className="text-cybm-muted">
                {saving.status === "saving" && "Guardando…"}
                {saving.status === "saved" && "Guardado"}
              </span>
            </div>
          </>
        )
      }
    </AccountSection>
  );
}
