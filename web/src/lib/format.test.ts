import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  formatClock,
  formatClosing,
  formatPrice,
  formatShortWeekday,
  formatTime,
  formatTimeAgo,
  marketTime,
} from "@/lib/format";
import { markets } from "@/lib/market";
import { messages } from "@/lib/messages";

const { MX, BR } = markets;

describe("precio", () => {
  it("usa la moneda y los miles de cada país", () => {
    expect(formatPrice(4300, MX)).toBe("$4,300");
    // Espacio duro: el precio no se parte en dos renglones.
    expect(formatPrice(4300, BR)).toBe("R$\u00a04.300");
  });

  it("sin país usa el de México", () => {
    expect(formatPrice(1234567)).toBe("$1,234,567");
  });
});

describe("hora y fecha", () => {
  it.each([
    [0, "12:05 a.m.", "00:05"],
    [12, "12:05 p.m.", "12:05"],
    [21, "9:05 p.m.", "21:05"],
  ])("a las %i h", (hour, mx, br) => {
    const date = new Date(2026, 11, 24, hour, 5);
    expect(formatTime(date, MX)).toBe(mx);
    expect(formatTime(date, BR)).toBe(br);
  });

  it("escribe el día en el idioma del país", () => {
    const date = new Date(2026, 11, 23);
    expect(formatShortWeekday(date, MX)).toBe("Mié 23 dic");
    expect(formatShortWeekday(date, BR)).toBe("Qua 23 dez");
  });

  it("marketTime da la hora del país, no la del dispositivo", () => {
    const date = new Date("2026-12-24T02:00:00Z");
    expect(formatTime(marketTime(date, MX), MX)).toBe("8:00 p.m.");
    expect(formatTime(marketTime(date, BR), BR)).toBe("23:00");
  });
});

describe("cierre", () => {
  const words = messages.MX.status;
  const now = new Date(2026, 11, 23, 12, 0);

  beforeEach(() => {
    vi.useFakeTimers({ now });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const closing = (seconds: number) =>
    formatClosing(new Date(now.getTime() + seconds * 1000), seconds, words, MX);

  it("en la última hora muestra el reloj", () => {
    expect(closing(3600)).toBe(`${words.closesIn} 60:00`);
    expect(closing(65)).toBe(`${words.closesIn} 1:05`);
    expect(formatClock(9)).toBe("0:09");
  });

  it("antes muestra la hora, y el día si no es hoy", () => {
    expect(closing(9 * 3600)).toBe(`${words.closesToday}, 9:00 p.m.`);
    expect(closing(33 * 3600)).toBe(
      `${words.closesOn("jue 24 dic")}, 9:00 p.m.`,
    );
  });

  it("dice hace cuánto fue una puja", () => {
    const t = messages.MX.timeAgo;
    const ago = (minutes: number) =>
      formatTimeAgo(now.getTime() - minutes * 60_000, t);
    expect(ago(0)).toBe(t.now);
    expect(ago(59)).toBe(t.minutes(59));
    expect(ago(60)).toBe(t.hours(1));
    expect(ago(24 * 60)).toBe(t.yesterday);
    expect(ago(48 * 60)).toBe(t.days(2));
  });
});
