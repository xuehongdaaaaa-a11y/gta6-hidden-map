import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    port: 5466,
    strictPort: true,
    allowedHosts: true,
  },
  preview: {
    host: true,
    port: 5467,
    strictPort: true,
    allowedHosts: true, // Allow external HTTPS tunnels (e.g. *.trycloudflare.com)
  },
  build: {
    target: "es2022",
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          maplibre: ["maplibre-gl"],
          react: ["react", "react-dom"],
          icons: ["lucide-react"],
        },
      },
    },
  },
});
