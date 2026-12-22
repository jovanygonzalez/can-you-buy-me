/** Precio en pesos sin decimales: $4,300. */
export function formatPrice(amount: number): string {
  return `$${amount.toLocaleString("es-MX")}`;
}
