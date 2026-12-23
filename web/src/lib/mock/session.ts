import { MOCK_TOKEN, clearSession, setSession, type Provider } from "@/lib/auth";

/**
 * Entrada simulada, sin proveedor ni backend: solo en desarrollo y solo para
 * el proveedor que no tiene Client ID en web/.env. El alias todavía no existe
 * en el .proto, por eso vive en localStorage.
 */

const ALIAS_KEY = "cybm_mock_alias";

/** Número que recibe quien no elige alias. */
export const BIDDER_NUMBER = 482;

export const SUGGESTED_ALIAS = "jade_verde";
export const ALIAS_IDEAS = ["obsidiana_7", "colibri_mx", "luna_31"];

const TAKEN = ["nopal_87", "mascara", "admin"];

export function signIn(provider: Provider): void {
  setSession(MOCK_TOKEN, provider);
}

/** Borra también el alias, para repetir la primera entrada. */
export function resetSession(): void {
  clearSession();
  window.localStorage.removeItem(ALIAS_KEY);
}

/** Alias guardado; "" si prefirió su número, null si todavía no elige. */
export function getAlias(): string | null {
  return window.localStorage.getItem(ALIAS_KEY);
}

export function saveAlias(alias: string): void {
  window.localStorage.setItem(ALIAS_KEY, alias);
}

export type AliasStatus = "empty" | "invalid" | "taken" | "free";

export function checkAlias(alias: string): AliasStatus {
  if (alias === "") return "empty";
  if (!/^[a-z0-9_ñ]{3,20}$/i.test(alias)) return "invalid";
  return TAKEN.includes(alias.toLowerCase()) ? "taken" : "free";
}
