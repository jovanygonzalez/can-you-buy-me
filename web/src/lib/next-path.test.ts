import { afterEach, describe, expect, it } from "vitest";

import {
  bidReturnUrl,
  loginPath,
  readNext,
  readPendingBid,
} from "@/lib/next-path";

const visit = (path: string) => window.history.replaceState(null, "", path);
afterEach(() => visit("/"));

describe("regreso después de entrar", () => {
  it("acepta una ruta de este sitio", () => {
    visit(`/login?next=${encodeURIComponent("/drops/7?pujar=1200")}`);
    const next = readNext();
    expect(next.origin).toBe(window.location.origin);
    expect(next.pathname + next.search).toBe("/drops/7?pujar=1200");
  });

  it.each([
    "https://otro.com",
    "//otro.com",
    "/\\otro.com",
    "/\t/otro.com",
    "javascript:alert(1)",
    "",
  ])("no sale del sitio con %j", (target) => {
    visit(`/login?next=${encodeURIComponent(target)}`);
    expect(readNext().href).toBe(`${window.location.origin}/account`);
  });
});

describe("puja pendiente", () => {
  it("sobrevive la ida y vuelta al login", () => {
    visit("/br/drops/8");
    visit(loginPath(bidReturnUrl(1200)));
    const next = readNext();
    expect(next.pathname).toBe("/br/drops/8");
    expect(readPendingBid(next.search)).toBe(1200);
  });

  it.each(["", "0", "-5", "1.5", "1e6", "abc", "12345678"])(
    "ignora el monto %j",
    (amount) => {
      expect(readPendingBid(`?pujar=${amount}`)).toBeNull();
    },
  );
});
