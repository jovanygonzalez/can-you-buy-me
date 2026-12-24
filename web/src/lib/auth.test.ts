import { afterEach, expect, it, vi } from "vitest";

import {
  clearSession,
  getUserId,
  isAuthenticated,
  setSession,
  subscribeSession,
} from "@/lib/auth";
import { fakeToken } from "@/lib/testing/live";

afterEach(clearSession);

it("lee la cuenta de un token vigente", () => {
  setSession(fakeToken(7), "google");
  expect(isAuthenticated()).toBe(true);
  expect(getUserId()).toBe(7);
});

it.each([
  ["vencido", fakeToken(7, -1)],
  ["dañado", "x.y.z"],
])("un token %s no es una sesión", (_, token) => {
  setSession(token, "google");
  expect(isAuthenticated()).toBe(false);
  expect(getUserId()).toBeNull();
});

it("avisa al entrar y al salir", () => {
  const onChange = vi.fn();
  const stop = subscribeSession(onChange);
  setSession(fakeToken(7), "google");
  clearSession();
  expect(onChange).toHaveBeenCalledTimes(2);
  stop();
  setSession(fakeToken(7), "google");
  expect(onChange).toHaveBeenCalledTimes(2);
});
