import { clearToken, getToken, setToken } from "@/lib/auth";

/**
 * Sesión simulada: entra sin proveedor ni backend. La reemplaza
 * AuthService.LoginWithProvider (ver google-login-button.tsx). El alias
 * todavía no existe en el .proto, por eso vive en localStorage.
 */

export type Provider = "google" | "apple";

const ALIAS_KEY = "cybm_mock_alias";

/** Número que recibe quien no elige alias. */
export const BIDDER_NUMBER = 482;

export const SUGGESTED_ALIAS = "jade_verde";
export const ALIAS_IDEAS = ["obsidiana_7", "colibri_mx", "luna_31"];

const TAKEN = ["nopal_87", "mascara", "admin"];

export function signIn(provider: Provider): void {
  setToken(`mock-${provider}`);
}

/** Con qué proveedor se entró. */
export function getProvider(): Provider {
  return getToken() === "mock-apple" ? "apple" : "google";
}

/** Borra también el alias, para repetir la primera entrada. */
export function resetSession(): void {
  clearToken();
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
