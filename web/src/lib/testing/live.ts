/** Ayudas para probar hooks de la subasta en vivo con el reloj simulado. */
import { act, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";

import { clearSession, setSession } from "@/lib/auth";

export function useFakeClock() {
  beforeEach(() => {
    vi.useFakeTimers();
    // Los avisos de red son parte de lo que se prueba.
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    cleanup();
    clearSession();
    vi.useRealTimers();
  });
}

/** Deja pasar tiempo; sin argumento, lo justo para pintar un cuadro. */
export const wait = (ms = 50) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

/** Hace algo y deja que la pantalla se actualice. */
export async function after(change: () => void) {
  act(change);
  await wait();
}

/** Token con la forma del backend; la firma no se revisa en el navegador. */
export function fakeToken(userId: number, secondsToExpire = 3600): string {
  const claims = {
    user_id: userId,
    exp: Math.floor(Date.now() / 1000) + secondsToExpire,
  };
  return `x.${btoa(JSON.stringify(claims))}.x`;
}

export const signIn = (userId: number) =>
  setSession(fakeToken(userId), "google");
