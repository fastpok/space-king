import { defineConfig } from "vite";

export default defineConfig({
  server: {
    port: 3000,
    proxy: {
      "/rooms": "http://localhost:2567",
    },
  },
});
