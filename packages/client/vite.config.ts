import { defineConfig } from "vite";

export default defineConfig({
  server: {
    // Listen on all interfaces so the dev client is reachable over the LAN
    // (e.g. from an Unraid host port mapping).
    host: true,
    port: 3000,
    proxy: {
      "/rooms": "http://localhost:2567",
    },
  },
});
