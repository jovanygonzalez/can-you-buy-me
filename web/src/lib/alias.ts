/**
 * El alias del usuario: lo guarda y lo sugiere AccountService. Con la sesión
 * simulada (solo desarrollo) no hay backend y responde lib/mock/session.
 */
import { MOCK_TOKEN, getToken, getUserId } from "@/lib/auth";
import { accountClient } from "@/lib/grpc";
import { toAppError } from "@/lib/grpc/errors";
import { failureText } from "@/lib/messages";
import * as mock from "@/lib/mock/session";

/** "unchecked": el formato es válido; si está ocupado se sabe al guardar. */
export type AliasStatus = "empty" | "invalid" | "taken" | "free" | "unchecked";

export const isMockSession = () => getToken() === MOCK_TOKEN;

export const bidderNumber = () =>
  isMockSession() ? mock.BIDDER_NUMBER : (getUserId() ?? 0);

/** Alias guardado; "" si puja con su número. */
export async function loadAlias(): Promise<string> {
  if (isMockSession()) return mock.getAlias() ?? "";
  return (await accountClient.getAccount({})).alias;
}

/** Alias libres al azar. El primero va en el campo y el resto como ideas. */
export async function suggestAliases(): Promise<string[]> {
  if (isMockSession()) return mock.suggestAliases();
  return (await accountClient.suggestAliases({})).aliases;
}

/** "" vuelve al número. Devuelve false si el alias no está disponible. */
export async function saveAlias(alias: string): Promise<boolean> {
  if (isMockSession()) {
    mock.saveAlias(alias);
    return true;
  }
  try {
    await accountClient.setAlias({ alias });
    return true;
  } catch (error) {
    if (toAppError(error).kind === "conflict") return false;
    throw error;
  }
}

/**
 * `free` son las sugerencias del servidor y `taken` lo que ya rechazó, ambos en
 * minúsculas. El formato es el de api/internal/account.
 */
export function checkAlias(
  alias: string,
  free: string[] = [],
  taken: string[] = [],
): AliasStatus {
  if (isMockSession()) return mock.checkAlias(alias);
  if (alias === "") return "empty";
  if (!/^[a-z0-9_ñ]{3,20}$/i.test(alias)) return "invalid";
  const lower = alias.toLowerCase();
  if (taken.includes(lower)) return "taken";
  return free.includes(lower) ? "free" : "unchecked";
}

export const canSave = (status: AliasStatus) =>
  status === "free" || status === "unchecked";

/** Qué decir si no se pudo guardar. */
export function aliasSaveError(error: unknown): string {
  const { kind } = toAppError(error);
  if (kind === "invalid") return "Usa de 3 a 20 letras, números o _";
  return `No pudimos guardar tu alias. ${failureText(kind)}`;
}
