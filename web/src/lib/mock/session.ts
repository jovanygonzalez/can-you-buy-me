import {
  MOCK_TOKEN,
  clearSession,
  setSession,
  type Provider,
} from "@/lib/auth";

/**
 * Entrada simulada, sin proveedor ni backend: solo en desarrollo y solo para
 * el proveedor que no tiene Client ID en web/.env. Sin backend, el alias vive
 * en localStorage; con sesión real lo guarda el servidor (lib/alias.ts).
 */

const ALIAS_KEY = "cybm_mock_alias";
const PRIVATE_KEY = "cybm_mock_private_profile";

/** Número que recibe quien no elige alias. */
export const BIDDER_NUMBER = 482;

const SUGGESTIONS = [
  ["jade_verde", "obsidiana_7", "colibri_mx", "luna_31"],
  ["cobre_solar", "ceiba_12", "ajolote_azul", "marea_serena"],
];
let round = 0;

/** Alterna dos tandas fijas, para probar "Otras ideas". */
export function suggestAliases(): string[] {
  return SUGGESTIONS[round++ % SUGGESTIONS.length];
}

const TAKEN = ["nopal_87", "mascara", "admin"];

export function signIn(provider: Provider): void {
  setSession(MOCK_TOKEN, provider);
}

/** Borra también el alias y la privacidad, para repetir la primera entrada. */
export function resetSession(): void {
  clearSession();
  window.localStorage.removeItem(ALIAS_KEY);
  window.localStorage.removeItem(PRIVATE_KEY);
}

/** Alias guardado; "" si prefirió su número, null si todavía no elige. */
export function getAlias(): string | null {
  return window.localStorage.getItem(ALIAS_KEY);
}

export function saveAlias(alias: string): void {
  window.localStorage.setItem(ALIAS_KEY, alias);
}

export const isProfilePrivate = (): boolean =>
  window.localStorage.getItem(PRIVATE_KEY) === "1";

export function saveProfilePrivate(isPrivate: boolean): void {
  window.localStorage.setItem(PRIVATE_KEY, isPrivate ? "1" : "0");
}

export type AliasStatus = "empty" | "invalid" | "taken" | "free";

export function checkAlias(alias: string): AliasStatus {
  if (alias === "") return "empty";
  if (!/^[a-z0-9_ñ]{3,20}$/i.test(alias)) return "invalid";
  return TAKEN.includes(alias.toLowerCase()) ? "taken" : "free";
}
