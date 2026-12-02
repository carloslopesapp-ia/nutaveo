import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      workbox: {
        // Módulo 4: o leitor de códigos (ZXing, ~1 MB) só se descarrega quando é preciso (iPhone),
        // e fica guardado depois da primeira vez.
        globIgnores: ["**/*.wasm"],
        runtimeCaching: [{ urlPattern: /\.wasm$/, handler: "CacheFirst", options: { cacheName: "nutaveo-wasm" } }],
      },
      includeAssets: ["favicon.png", "apple-touch-icon.png", "logo-word.png", "logo.png"],
      manifest: {
        name: "Nutaveo",
        short_name: "Nutaveo",
        description: "Educação alimentar: saber o que comes para viver com saúde.",
        lang: "pt-PT",
        start_url: "/",
        display: "standalone",
        background_color: "#FCF8F3",
        theme_color: "#26582E",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
    }),
  ],
});
