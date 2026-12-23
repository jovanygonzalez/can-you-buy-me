/** Precio en pesos sin decimales: $4,300. */
export function formatPrice(amount: number): string {
  return `$${amount.toLocaleString("es-MX")}`;
}

/** Reloj de cierre: 42:10. */
export function formatClock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Tiempo transcurrido en palabras: "Hace 5 min", "Ayer". */
export function formatTimeAgo(timestamp: number): string {
  const minutes = Math.floor((Date.now() - timestamp) / 60_000);
  if (minutes < 1) return "Hace un momento";
  if (minutes < 60) return `Hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Hace ${hours} h`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "Ayer" : `Hace ${days} días`;
}

const shortMonth = new Intl.DateTimeFormat("es-MX", { month: "short" });
const shortWeekday = new Intl.DateTimeFormat("es-MX", { weekday: "short" });
const longMonth = new Intl.DateTimeFormat("es-MX", { month: "long" });
const longWeekday = new Intl.DateTimeFormat("es-MX", { weekday: "long" });

/** "14 dic" */
export function formatShortDate(date: Date): string {
  return `${date.getDate()} ${shortMonth.format(date).replace(".", "")}`;
}

/** "7 dic 2026" */
export function formatShortDateYear(date: Date): string {
  return `${formatShortDate(date)} ${date.getFullYear()}`;
}

/** "9:04 p.m." */
export function formatTime(date: Date): string {
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours % 12 || 12}:${minutes} ${hours < 12 ? "a.m." : "p.m."}`;
}

/** "Mié 23 dic" */
export function formatShortWeekday(date: Date): string {
  const weekday = shortWeekday.format(date).replace(".", "");
  return `${weekday[0].toUpperCase()}${weekday.slice(1)} ${formatShortDate(date)}`;
}

/** "2 de diciembre" */
export function formatLongDate(date: Date): string {
  return `${date.getDate()} de ${longMonth.format(date)}`;
}

/** "miércoles 23 de diciembre" */
export function formatLongWeekday(date: Date): string {
  return `${longWeekday.format(date)} ${formatLongDate(date)}`;
}
