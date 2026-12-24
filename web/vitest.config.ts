import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": "/src" } },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    restoreMocks: true,
    // Los formatos usan la hora del dispositivo: fijarla para que las pruebas
    // den lo mismo en cualquier máquina; el CI corre en UTC.
    env: { TZ: "America/Mexico_City" },
  },
});
