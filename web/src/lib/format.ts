import { defaultMarket, type Market } from "@/lib/market";
import type { Messages } from "@/lib/messages";

// Sin país, todos los formatos usan el de México.

/** Cantidad con separador de miles: 4,300. */
export function formatNumber(
  amount: number,
  market: Market = defaultMarket,
): string {
  return amount.toLocaleString(market.lang);
}

/** Precio sin decimales: $4,300 en México, R$ 4.300 en Brasil. */
export function formatPrice(
  amount: number,
  market: Market = defaultMarket,
): string {
  return `${market.symbol}${formatNumber(amount, market)}`;
}

/** Reloj de cierre: 42:10. */
export function formatClock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Con más tiempo que esto se dice la hora de cierre en vez del reloj. */
const CLOCK_FROM_SECONDS = 3600;

/** "Cierra en 42:10", en dos partes para poder darles distinto tamaño. */
export function closingParts(
  closesAt: Date,
  secondsLeft: number,
  words: Messages["status"],
  market: Market = defaultMarket,
): { label: string; value: string; ticking: boolean } {
  if (secondsLeft <= CLOCK_FROM_SECONDS) {
    return {
      label: words.closesIn,
      value: formatClock(secondsLeft),
      ticking: true,
    };
  }
  const today = closesAt.toDateString() === new Date().toDateString();
  return {
    label: today
      ? words.closesToday
      : words.closesOn(formatShortWeekday(closesAt, market).toLowerCase()),
    value: formatTime(closesAt, market),
    ticking: false,
  };
}

/** "Cierra en 42:10", "Cierra hoy, 9:00 p.m." o "Cierra jue 24 dic, 9:00 p.m." */
export function formatClosing(
  ...args: Parameters<typeof closingParts>
): string {
  const { label, value, ticking } = closingParts(...args);
  return ticking ? `${label} ${value}` : `${label}, ${value}`;
}

/** Tiempo transcurrido en palabras: "Hace 5 min", "Ayer". */
export function formatTimeAgo(
  timestamp: number,
  words: Messages["timeAgo"],
): string {
  const minutes = Math.floor((Date.now() - timestamp) / 60_000);
  if (minutes < 1) return words.now;
  if (minutes < 60) return words.minutes(minutes);
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return words.hours(hours);
  const days = Math.floor(hours / 24);
  return days === 1 ? words.yesterday : words.days(days);
}

/**
 * La misma fecha con la hora del país, para darla a las funciones de abajo. Lo
 * necesita lo que se escribe en el build: el servidor suele estar en UTC.
 */
export function marketTime(date: Date, market: Market = defaultMarket): Date {
  return new Date(date.toLocaleString("en-US", { timeZone: market.timeZone }));
}

/** Nombre del mes o del día en el idioma del país, sin punto final. */
function dateName(
  date: Date,
  options: Pick<Intl.DateTimeFormatOptions, "month" | "weekday">,
  market: Market,
): string {
  return date.toLocaleDateString(market.lang, options).replace(".", "");
}

/** "14 dic" */
export function formatShortDate(
  date: Date,
  market: Market = defaultMarket,
): string {
  return `${date.getDate()} ${dateName(date, { month: "short" }, market)}`;
}

/** "7 dic 2026" */
export function formatShortDateYear(
  date: Date,
  market: Market = defaultMarket,
): string {
  return `${formatShortDate(date, market)} ${date.getFullYear()}`;
}

/** "9:04 p.m." en México, "21:04" en Brasil. */
export function formatTime(date: Date, market: Market = defaultMarket): string {
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, "0");
  if (!market.hour12) return `${String(hours).padStart(2, "0")}:${minutes}`;
  return `${hours % 12 || 12}:${minutes} ${hours < 12 ? "a.m." : "p.m."}`;
}

/** "Mié 23 dic" */
export function formatShortWeekday(
  date: Date,
  market: Market = defaultMarket,
): string {
  const weekday = dateName(date, { weekday: "short" }, market);
  return `${weekday[0].toUpperCase()}${weekday.slice(1)} ${formatShortDate(date, market)}`;
}

/** "Jueves, 8:00 p.m." */
export function formatWeekdayTime(
  date: Date,
  market: Market = defaultMarket,
): string {
  const weekday = dateName(date, { weekday: "long" }, market);
  return `${weekday[0].toUpperCase()}${weekday.slice(1)}, ${formatTime(date, market)}`;
}

/** "2 de diciembre" */
export function formatLongDate(
  date: Date,
  market: Market = defaultMarket,
): string {
  return `${date.getDate()} de ${dateName(date, { month: "long" }, market)}`;
}

/** "miércoles 23 de diciembre" */
export function formatLongWeekday(
  date: Date,
  market: Market = defaultMarket,
): string {
  return `${dateName(date, { weekday: "long" }, market)} ${formatLongDate(date, market)}`;
}
