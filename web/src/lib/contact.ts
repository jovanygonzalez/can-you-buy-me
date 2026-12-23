const EMAIL: string | undefined = import.meta.env.PUBLIC_CONTACT_EMAIL;

/** Enlace de correo; sin dirección configurada lleva a la sección Vender. */
export function contactHref(subject?: string): string {
  if (!EMAIL) return "/#vender";
  return subject
    ? `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}`
    : `mailto:${EMAIL}`;
}
