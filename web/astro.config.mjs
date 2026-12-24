// @ts-check
import { defineConfig } from "astro/config";

import tailwindcss from "@tailwindcss/vite";

import react from "@astrojs/react";

// `astro check`, `sync` y `build` preparan React en modo producción. Si usan la
// misma caché que `astro dev`, el servidor abierto entrega ese React y las islas
// fallan con "jsxDEV is not a function".
const separateProductionCache = {
  name: "separate-production-cache",
  /** @param {unknown} _ @param {{ mode: string }} env */
  config: (_, { mode }) =>
    mode === "production" ? { cacheDir: "node_modules/.vite-production" } : {},
};

// https://astro.build/config
export default defineConfig({
  vite: {
    plugins: [tailwindcss(), separateProductionCache],
  },

  // Brasil no tiene landing propia todavía.
  redirects: { "/br": "/br/drops" },

  integrations: [react()],
});
