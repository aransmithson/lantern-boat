import { defineConfig } from 'vite';

import { cloudflare } from "@cloudflare/vite-plugin";

export default defineConfig({
  base: './',

  server: {
    port: 5173,
    open: false
  },

  plugins: [cloudflare()]
});
