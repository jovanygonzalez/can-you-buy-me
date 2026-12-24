// @ts-check
import { defineConfig } from "astro/config";

import tailwindcss from "@tailwindcss/vite";

import react from "@astrojs/react";

// https://astro.build/config
export default defineConfig({
  vite: {
    plugins: [tailwindcss()],
  },

  // Brasil no tiene landing propia todavía.
  redirects: { "/br": "/br/drops" },

  integrations: [react()],
});
