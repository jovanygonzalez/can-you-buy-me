/**
 * Manejo de sesión JWT en localStorage.
 *
 * Único punto de acceso al token: todas las páginas e islas React comparten
 * origen, así que leen la misma sesión. Usar estas funciones en lugar de
 * acceder a localStorage directamente.
 *
 * Todas las funciones son SSR-safe (Astro pre-renderiza en el server, donde
 * no existe `window`): devuelven null / no-op fuera del navegador.
 */

export type Provider = "google" | "apple";

const TOKEN_KEY = "cybm_jwt";
const PROVIDER_KEY = "cybm_provider";
const END_KEY = "cybm_session_end";

/** Por qué ya no hay sesión. */
export type SessionEnd = "signedOut" | "expired" | "removed";

/** Tokens de la entrada simulada (lib/mock/session.ts); solo en desarrollo. */
export const MOCK_TOKEN = "mock";

/** Avisa a las islas de esta página; `storage` solo llega a las otras pestañas. */
const changes = new EventTarget();
const notify = () => changes.dispatchEvent(new Event("change"));

/**
 * Llama a `onChange` cuando la sesión pudo cambiar: aquí, en otra pestaña o al
 * volver a la página, donde pudo vencer o quedar vieja con "atrás". Devuelve
 * cómo dejar de escuchar.
 */
export function subscribeSession(onChange: () => void): () => void {
  changes.addEventListener("change", onChange);
  window.addEventListener("storage", onChange);
  window.addEventListener("pageshow", onChange);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    changes.removeEventListener("change", onChange);
    window.removeEventListener("storage", onChange);
    window.removeEventListener("pageshow", onChange);
    document.removeEventListener("visibilitychange", onChange);
  };
}

interface Claims {
  user_id?: number;
  email?: string;
  /** Vencimiento, en segundos. */
  exp?: number;
}

/** Contenido del JWT. No verifica la firma: eso lo hace el backend. */
function readClaims(token: string): Claims | null {
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(payload), (char) => char.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes)) as Claims;
  } catch {
    return null;
  }
}

function isUsable(token: string): boolean {
  if (token === MOCK_TOKEN) return import.meta.env.DEV;
  const exp = readClaims(token)?.exp;
  return exp !== undefined && exp * 1000 > Date.now();
}

/** Devuelve el JWT actual, o null si no hay sesión, ya venció o estamos en SSR. */
export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  const token = window.localStorage.getItem(TOKEN_KEY);
  return token && isUsable(token) ? token : null;
}

/** Guarda la sesión después de entrar. */
export function setSession(token: string, provider: Provider): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TOKEN_KEY, token);
  window.localStorage.setItem(PROVIDER_KEY, provider);
  window.localStorage.removeItem(END_KEY);
  notify();
}

/** Cierra la sesión porque la persona lo pidió. */
export function clearSession(): void {
  endSession("signedOut");
}

/** Borra la sesión y recuerda por qué, también para las otras pestañas. */
export function endSession(end: SessionEnd): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(END_KEY, end);
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(PROVIDER_KEY);
  notify();
}

/** Por qué terminó la última sesión; null si hay una o nunca la hubo. */
export function getSessionEnd(): SessionEnd | null {
  if (typeof window === "undefined" || isAuthenticated()) return null;
  // Venció sola: el token sigue guardado.
  if (window.localStorage.getItem(TOKEN_KEY)) return "expired";
  return window.localStorage.getItem(END_KEY) as SessionEnd | null;
}

/** True si hay una sesión sin vencer. La firma la valida el backend. */
export function isAuthenticated(): boolean {
  return getToken() !== null;
}

/** Con qué proveedor se entró. */
export function getProvider(): Provider {
  if (typeof window === "undefined") return "google";
  return window.localStorage.getItem(PROVIDER_KEY) === "apple"
    ? "apple"
    : "google";
}

/** Id de la cuenta, que también es su número de postor; null igual que el correo. */
export function getUserId(): number | null {
  const token = getToken();
  return (token && readClaims(token)?.user_id) || null;
}

/** Correo de la cuenta; null sin sesión o con la simulada. */
export function getEmail(): string | null {
  const token = getToken();
  return (token && readClaims(token)?.email) || null;
}
