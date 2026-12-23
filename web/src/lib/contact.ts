const EMAIL: string | undefined = import.meta.env.PUBLIC_CONTACT_EMAIL;

/** Correo de ayuda para quien ya tiene cuenta o una compra. */
export const SUPPORT_EMAIL = EMAIL ?? "hola@canyoubuyme.com";

export function supportHref(subject?: string): string {
  const query = subject ? `?subject=${encodeURIComponent(subject)}` : "";
  return `mailto:${SUPPORT_EMAIL}${query}`;
}

/** Enlace de correo; sin dirección configurada lleva a la sección Vender. */
export function contactHref(subject?: string): string {
  if (!EMAIL) return "/#vender";
  return subject
    ? `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}`
    : `mailto:${EMAIL}`;
}
